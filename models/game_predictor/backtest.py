"""Test every option on seasons it has not seen, next to the betting line.

For each season since 2020, an option learns from all earlier seasons and then predicts every game
of that one. Within the season its inputs move on week by week, as they would on the site.

Reads:  the tables in data.py.
Writes: validation.csv, ranges.csv, calibration.csv, situations.csv and weights.csv in this folder,
        and every single prediction in data/build/predictor_test.parquet.
Run:    uv run python -m models.game_predictor.backtest
"""

from collections.abc import Callable, Mapping
from pathlib import Path

import duckdb
import numpy as np
import pandas as pd

from models.game_predictor.data import Tables, load_tables
from models.game_predictor.inputs import add_unit_edges, game_inputs, weekly_unit_ratings
from models.game_predictor.model import OPTIONS, VARIANTS, Option, train
from models.unit_scores.definitions import UNITS
from models.unit_scores.training import fit, season_halves
from pipeline.config import BUILD_DIR
from pipeline.download import load_schedule
from pipeline.season import today_eastern

FOLDER = Path(__file__).parent
PREDICTIONS_PATH = BUILD_DIR / "predictor_test.parquet"

# The settings in ratings.py were picked on earlier seasons than this one
FIRST_TEST_SEASON = 2020
YARDSTICKS = {"home_team": "Always the home team", "betting_line": "Betting line"}
METHODS = OPTIONS | VARIANTS
MEASURES = ("accuracy", "log_loss", "brier", "points_missed")
# Edges of the groups in the calibration table: the chance given to the favorite
CHANCE_GROUPS = (0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 1.0)
# A starter this much worse per dropback than the team's usual passers counts as a clear step down.
# Over a game of 35 dropbacks it is nearly 2 points. It happened in one test game out of six
STEP_DOWN = -0.05
SEED = 42


def roll_forward(
    games: pd.DataFrame,
    options: Mapping[str, Option],
    add_units: Callable[[pd.DataFrame, int], pd.DataFrame] | None = None,
    first_season: int = FIRST_TEST_SEASON,
) -> pd.DataFrame:
    """Predict every finished game since the first season to test, from earlier games only.

    Args:
        games: Every game with its inputs, from game_inputs.
        options: What to test, next to both yardsticks.
        add_units: Adds the edges in our unit scores, from unit_edge_maker. Only needed for options
            that look at them.
        first_season: The first season to predict.

    Returns:
        One row per game and method, with the home team's chance and the points it should win by.
    """
    games = games[games["margin"].notna()]
    parts = []
    for season in range(first_season, games["season"].max() + 1):
        known = games[games["season"] <= season]
        if add_units:
            known = add_units(known, season)
        past, test = known[known["season"] < season], known[known["season"] == season]
        predicted = {"home_team": home_team(past, test), "betting_line": betting_line(test)}
        for name, option in options.items():
            predicted[name] = train(past, option).predict(test)
        parts += [test.join(columns).assign(method=name) for name, columns in predicted.items()]
    return pd.concat(parts, ignore_index=True)


def unit_edge_maker(tables: Tables) -> Callable[[pd.DataFrame, int], pd.DataFrame]:
    """Prepare our unit scores, and return a function that adds their edges to games.

    That function also takes the season to predict, since the weights behind the scores may only
    come from seasons before it.
    """
    ratings = weekly_unit_ratings(tables)
    # The latest season may not have a second half yet, and nothing is predicted from it
    finished = tables.team_games[tables.team_games["season"] < tables.games["season"].max()]
    halves = pd.concat(season_halves(rows) for _, rows in finished.groupby("season"))
    return lambda games, season: add_unit_edges(games, ratings, unit_weights(halves, season))


def unit_weights(halves: pd.DataFrame, season: int) -> dict[str, dict[str, float]]:
    """What the weights of our unit scores would have been, learned before this season."""
    earlier = halves[halves["season"] < season]
    return {name: fit(earlier, unit).to_dict() for name, unit in UNITS.items()}


def home_team(past: pd.DataFrame, test: pd.DataFrame) -> pd.DataFrame:
    """First yardstick: every home team gets what home teams did on average before."""
    chance = (past.loc[past["margin"] != 0, "margin"] > 0).mean()
    return pd.DataFrame({"chance": chance, "points": past["margin"].mean()}, test.index)


def betting_line(test: pd.DataFrame) -> pd.DataFrame:
    """Second yardstick: the chance and the points in the betting line."""
    return pd.DataFrame({"chance": test["line_chance"], "points": test["line_points"]})


def misses(predictions: pd.DataFrame) -> pd.DataFrame:
    """How each prediction did on every measure. A method's score is the average of its rows.

    accuracy is 1 if the favorite won, and half for a call of exactly 50%. log_loss and brier are
    lower when the winner was given a higher chance. points_missed is how far off the margin was.
    Nobody wins a tie, so it only counts for the margin.
    """
    home_won = predictions["margin"] > 0
    winner_chance = predictions["chance"].where(home_won, 1 - predictions["chance"])
    result = pd.DataFrame(
        {
            "accuracy": (np.sign(winner_chance - 0.5) + 1) / 2,
            "log_loss": -np.log(winner_chance),
            "brier": (1 - winner_chance) ** 2,
        }
    ).where(predictions["margin"] != 0)
    return result.assign(points_missed=(predictions["points"] - predictions["margin"]).abs())


def by_season(predictions: pd.DataFrame) -> pd.DataFrame:
    """Each method's average on every measure, for each season and for all of them together."""
    rows = predictions[["method", "season"]].join(misses(predictions))
    everything = rows.assign(season="all")
    groups = pd.concat([rows, everything]).groupby(["method", "season"], sort=False)
    return groups[list(MEASURES)].mean().assign(games=groups.size()).reset_index()


def ranges(predictions: pd.DataFrame, draws: int = 5000) -> pd.DataFrame:
    """95% ranges over all test games, from drawing the games again and again (bootstrap).

    Every method is judged on the same draws, so the range of a difference is fair.

    Returns:
        One row per method, measure and comparison: with nothing (its own score), with both
        yardsticks, and for our own methods with the simpler one named in model.py.
    """
    rows = predictions[["game_id", "method"]].join(misses(predictions))
    table = rows.pivot(index="game_id", columns="method", values=list(MEASURES))
    values = table.to_numpy()
    rng = np.random.default_rng(SEED)
    draw = pd.DataFrame(
        [
            np.nanmean(values[rng.integers(0, len(values), len(values))], axis=0)
            for _ in range(draws)
        ],
        columns=table.columns,
    )
    average = table.mean()
    result = []
    for measure, method in table.columns:
        others = {*YARDSTICKS, METHODS[method].compared_with if method in METHODS else None}
        # Kept in the order of the columns, so that the file only changes when a number does
        for against in (None, *(name for name in table[measure] if name in others - {method})):
            value, drawn = average[measure, method], draw[measure, method]
            if against:
                value, drawn = value - average[measure, against], drawn - draw[measure, against]
            low, high = np.percentile(drawn, [2.5, 97.5])
            result.append((method, measure, against, value, low, high))
    return pd.DataFrame(result, columns=["method", "measure", "against", "value", "low", "high"])


def calibration(predictions: pd.DataFrame) -> pd.DataFrame:
    """When a method gives the favorite 70%, how often does the favorite win?

    Returns:
        One row per method and group of chances: the average chance given, the share that won, and
        the 95% range of that share.
    """
    decided = predictions[predictions["margin"] != 0]
    home_favored = decided["chance"] >= 0.5
    favorite = pd.DataFrame(
        {
            "method": decided["method"],
            "expected": decided["chance"].where(home_favored, 1 - decided["chance"]),
            "won": home_favored == (decided["margin"] > 0),
        }
    )
    favorite["group"] = pd.cut(favorite["expected"], CHANCE_GROUPS, right=False).astype(str)
    table = (
        favorite.groupby(["method", "group"])
        .agg(games=("won", "size"), expected=("expected", "mean"), happened=("won", "mean"))
        .reset_index()
    )
    margin_of_error = 1.96 * np.sqrt(table["happened"] * (1 - table["happened"]) / table["games"])
    return table.assign(
        low=table["happened"] - margin_of_error,
        high=(table["happened"] + margin_of_error).clip(upper=1),
    )


def kinds_of_games(predictions: pd.DataFrame) -> dict[str, pd.Series]:
    """Mark the games where something is hard to know. A game can be of several kinds."""
    regular = predictions["game_type"] == "REG"
    # A season still being played has not reached its last week
    ended = predictions.loc[predictions["game_type"] == "SB", "season"].unique()
    last_week = predictions["season"].map(predictions[regular].groupby("season")["week"].max())
    weaker_passer = predictions[["home_passer_change", "away_passer_change"]].min(axis=1)
    kinds = {
        "Weeks 1 to 4": regular & (predictions["week"] <= 4),
        "Last week of the regular season": (
            regular & predictions["season"].isin(ended) & (predictions["week"] == last_week)
        ),
        "Playoffs": ~regular,
        "A clearly weaker passer than usual starts": weaker_passer < STEP_DOWN,
    }
    return kinds | {"All other games": ~pd.concat(kinds, axis=1).any(axis=1)}


def situations(predictions: pd.DataFrame) -> pd.DataFrame:
    """Each method's score in each kind of game."""
    scores = predictions[["method"]].join(misses(predictions))
    parts = []
    for kind, rows in kinds_of_games(predictions).items():
        groups = scores[rows].groupby("method")
        averages = groups[list(MEASURES)].mean()
        parts.append(averages.assign(games=groups.size(), situation=kind))
    return pd.concat(parts).reset_index()


def disagreements(predictions: pd.DataFrame, method: str) -> dict[str, float]:
    """The games where a method and the betting line name different winners, and who was right."""
    wide = predictions.pivot(index="game_id", columns="method", values="chance")
    # In the same order as the table above, which is sorted by game
    margin = predictions.groupby("game_id")["margin"].first()
    differ = (wide[method] > 0.5) != (wide["betting_line"] > 0.5)
    decided = differ & (margin != 0) & (wide["betting_line"] != 0.5)
    right = (wide[method] > 0.5) == (margin > 0)
    return {"games": int(decided.sum()), "right": float(right[decided].mean())}


def input_worth(games: pd.DataFrame, options: Mapping[str, Option]) -> pd.DataFrame:
    """What each input is worth in the latest season, learned from all seasons before it.

    Returns:
        One row per option and input: the points of margin for one unit of it, and how many points
        it moves the margin in an average game.
    """
    past = games[games["season"] < games["season"].max()]
    parts = {}
    for name, option in options.items():
        predictor = train(past, option)
        parts[name] = pd.DataFrame(
            {
                "points_per_unit": predictor.points_per_input(),
                "average_points": predictor.reasons(past).abs().mean(),
            }
        )
    return pd.concat(parts, names=["method", "input"]).reset_index()


def main() -> None:
    """Run the whole test and save what it found."""
    tables = load_tables(load_schedule(), today_eastern())
    games, add_units = game_inputs(tables), unit_edge_maker(tables)
    predictions = roll_forward(games, METHODS, add_units)
    PREDICTIONS_PATH.parent.mkdir(parents=True, exist_ok=True)
    duckdb.from_df(predictions).write_parquet(PREDICTIONS_PATH.as_posix())
    results = {
        "validation": by_season(predictions),
        "ranges": ranges(predictions),
        "calibration": calibration(predictions[~predictions["method"].isin(VARIANTS)]),
        "situations": situations(predictions[~predictions["method"].isin(VARIANTS)]),
        "weights": input_worth(add_units(games, games["season"].max()), OPTIONS),
    }
    for name, table in results.items():
        table.round(4).to_csv(FOLDER / f"{name}.csv", index=False, lineterminator="\n")
    overall = results["validation"].query("season == 'all'").set_index("method")
    print(overall.round(3).to_string())


if __name__ == "__main__":
    main()
