"""The game predictor uses only facts from before kickoff, and its test is scored correctly."""

import itertools

import duckdb
import numpy as np
import pandas as pd
import pytest

from models.game_predictor.backtest import (
    METHODS,
    by_season,
    calibration,
    disagreements,
    input_worth,
    misses,
    ranges,
    roll_forward,
    situations,
    unit_edge_maker,
    unit_weights,
)
from models.game_predictor.data import Tables, load_games
from models.game_predictor.inputs import (
    add_unit_edges,
    game_inputs,
    passer_change,
    week_inputs,
)
from models.game_predictor.model import OPTIONS, Option, train
from models.game_predictor.ratings import (
    NEWCOMER_EPA,
    earlier_games,
    passer_values,
    points_ratings,
    unit_ratings,
    usual_passing,
)
from models.game_predictor.upcoming import next_games
from models.unit_scores.definitions import MEASURES
from models.unit_scores.scores import apply_weights
from models.unit_scores.training import season_halves
from pipeline.config import TEAMS
from pipeline.tables import run_sql
from tests.conftest import DAY_AFTER_WEEK_15

EDGES = ["points_edge", "offense_edge", "defense_edge", "passer_edge"]
WITHOUT_UNITS = {name: OPTIONS[name] for name in ("points", "quarterback")}
LEAGUE = [f"T{number}" for number in range(8)]


@pytest.fixture(scope="module")
def league() -> Tables:
    """Three made-up seasons of 10 weeks. T7 is the best of eight teams and T0 the worst."""
    rng = np.random.default_rng(1)
    games, offense, passers, team_games = [], [], [], []
    for season, week in itertools.product((2018, 2019, 2020), range(1, 11)):
        for home, away in rng.permutation(len(LEAGUE)).reshape(-1, 2):
            game = {"season": season, "week": week, "game_id": f"{season}_{week}_{home}_{away}"}
            # Every fourth game or so, a backup starts
            starters = {
                team: f"{rng.choice(['QB', 'QB', 'QB', 'backup'])}{team}" for team in (home, away)
            }
            games.append(
                game
                | {"home": LEAGUE[home], "away": LEAGUE[away], "home_edge": 1, "rest_edge": 0}
                | {"home_passer": starters[home], "away_passer": starters[away]}
                | {"line_points": 3 * (home - away) + 2.0, "line_chance": 0.55}
                | {"margin": round(3 * (home - away) + 2 + rng.normal(0, 10)) or 1}
            )
            for off, rival in ((home, away), (away, home)):
                epa = (off - rival) / 20 + rng.normal(0, 0.1)
                side = game | {"off": LEAGUE[off], "def": LEAGUE[rival], "home": off == home}
                offense.append(side | {"plays": 60, "epa_sum": 60 * epa})
                passer = {"team": LEAGUE[off], "passer": starters[off]}
                passers.append(game | passer | {"dropbacks": 35, "epa": 35 * epa})
                counts = {name: rng.uniform(1, 9) for pair in MEASURES.values() for name in pair}
                team_games.append(side | counts)
    return Tables(*(pd.DataFrame(rows) for rows in (games, offense, passers, team_games)))


def with_other_results(tables: Tables, first: tuple[int, int], last: tuple[int, int]) -> Tables:
    """The same league, with other results and plays from one (season, week) through another."""

    def change(rows: pd.DataFrame, columns: list[str]) -> pd.DataFrame:
        weeks = zip(rows["season"], rows["week"], strict=True)
        hit = [first <= week <= last for week in weeks]
        changed = rows.copy()
        changed.loc[hit, columns] = -3 * rows.loc[hit, columns] - 5
        return changed

    counts = sorted({top for top, _ in MEASURES.values()})
    return Tables(
        change(tables.games, ["margin"]),
        change(tables.offense, ["epa_sum"]),
        change(tables.passers, ["epa"]),
        change(tables.team_games, counts),
    )


@pytest.mark.parametrize(("season", "week"), [(2019, 7), (2020, 1)])
def test_a_game_never_reaches_its_own_inputs(league: Tables, season: int, week: int) -> None:
    """Rewrite a week and all that follows. Its games must look just the same before kickoff."""
    rewritten = with_other_results(league, (season, week), (2020, 10))
    before, after = (week_inputs(tables, season, week)[EDGES] for tables in (league, rewritten))
    pd.testing.assert_frame_equal(before, after)
    before, after = (
        unit_ratings(earlier_games(tables.team_games, season, week))
        for tables in (league, rewritten)
    )
    pd.testing.assert_frame_equal(before, after)


def test_the_week_before_does_reach_them(league: Tables) -> None:
    """Without this, the test above would also pass if the inputs never moved at all."""
    rewritten = with_other_results(league, (2019, 6), (2019, 6))
    before, after = (week_inputs(tables, 2019, 7)[EDGES] for tables in (league, rewritten))
    assert (before != after).all().all()
    before, after = (
        unit_ratings(earlier_games(tables.team_games, 2019, 7)) for tables in (league, rewritten)
    )
    assert (before != after).all().all()


@pytest.fixture(scope="module")
def tested(league: Tables) -> pd.DataFrame:
    """The made-up 2020 season, predicted by the options without unit scores."""
    return roll_forward(game_inputs(league), WITHOUT_UNITS)


def test_a_season_is_predicted_without_learning_from_it(
    league: Tables, tested: pd.DataFrame
) -> None:
    """Week 1 of 2020 comes from earlier seasons, whatever happens in 2020."""
    rewritten = with_other_results(league, (2020, 1), (2020, 10))
    before, after = (
        rows.query("week == 1")[["method", "chance", "points"]]
        for rows in (tested, roll_forward(game_inputs(rewritten), WITHOUT_UNITS))
    )
    assert set(before["method"]) == {"home_team", "betting_line", *WITHOUT_UNITS}
    pd.testing.assert_frame_equal(before, after)


def test_unit_weights_come_from_earlier_seasons(league: Tables) -> None:
    rewritten = with_other_results(league, (2020, 1), (2020, 10))
    before, after = (
        pd.concat(season_halves(rows) for _, rows in tables.team_games.groupby("season"))
        for tables in (league, rewritten)
    )
    assert unit_weights(before, 2020) == unit_weights(after, 2020)
    assert unit_weights(before, 2021) != unit_weights(after, 2021)


def test_unit_scores_go_through_the_whole_test_without_a_leak(league: Tables) -> None:
    rewritten = with_other_results(league, (2020, 1), (2020, 10))
    option = {"unit_scores": OPTIONS["unit_scores"]}
    before, after = (
        roll_forward(game_inputs(tables), option, unit_edge_maker(tables)).query(
            "method == 'unit_scores' and week == 1"
        )[["chance", "points"]]
        for tables in (league, rewritten)
    )
    assert len(before) == 4 and before.notna().all().all()
    pd.testing.assert_frame_equal(before, after)


def test_saved_weights_are_learned_before_the_latest_season(league: Tables) -> None:
    games = game_inputs(league)
    worth = input_worth(games, WITHOUT_UNITS).set_index(["method", "input"])
    past = games[games["season"] < 2020]
    predictor = train(past, OPTIONS["points"])
    expected = predictor.points_per_input()
    assert worth.loc["points", "points_per_unit"].to_dict() == pytest.approx(expected.to_dict())
    # Every game in this league has a home team, so home field moves each by the same
    moved = worth.loc[("points", "home_edge"), "average_points"]
    assert moved == pytest.approx(abs(expected["home_edge"]))


def test_the_betting_line_is_never_an_input(league: Tables, tested: pd.DataFrame) -> None:
    known = {"home_edge", "rest_edge", *EDGES}
    for option in METHODS.values():
        assert all(name in known or name.startswith("unit_") for name in option.inputs)
    no_line = league._replace(games=league.games.assign(line_points=0.0, line_chance=0.5))
    before, after = (
        rows.query("method != 'betting_line'")["chance"]
        for rows in (tested, roll_forward(game_inputs(no_line), WITHOUT_UNITS))
    )
    pd.testing.assert_series_equal(before, after)


def test_unit_edges_compare_the_scores_from_before_each_week(league: Tables) -> None:
    games = league.games.query("season == 2019 and week == 7")
    ratings = unit_ratings(earlier_games(league.team_games, 2019, 7))
    by_week = pd.concat({(2019, 7): ratings}, names=["season", "week", "team"])
    halves = pd.concat(season_halves(rows) for _, rows in league.team_games.groupby("season"))
    weights = unit_weights(halves, 2020)
    edges = add_unit_edges(games, by_week, weights)
    scores = apply_weights(ratings, weights)
    first = edges.iloc[0]
    for unit in ("offensive_line", "defense"):
        expected = scores.loc[first["home"], unit] - scores.loc[first["away"], unit]
        assert first[f"unit_{unit}_edge"] == pytest.approx(expected)


def test_real_results_from_a_week_do_not_change_its_ratings(schedule: pd.DataFrame) -> None:
    """The same week 15 ratings on the morning of its first game and after its last."""
    before, after = (
        points_ratings(earlier_games(load_games(schedule, today), 2026, 15))
        for today in ("2026-12-17", DAY_AFTER_WEEK_15)
    )
    assert set(before.index) == TEAMS
    pd.testing.assert_series_equal(before, after)


def test_ratings_find_the_better_teams(league: Tables) -> None:
    ratings = points_ratings(earlier_games(league.games, 2020, 11))
    assert ratings.rank().corr(pd.Series(range(8), LEAGUE)) > 0.9
    # Neighbors in this league are 3 points apart. The pull toward average must make that less
    assert 1 < (ratings["T7"] - ratings["T0"]) / 7 < 3


def test_last_season_counts_for_less(league: Tables) -> None:
    rows = earlier_games(league.games, 2020, 3)
    assert sorted(set(zip(rows["season"], rows["weight"], strict=True))) == [(2019, 0.3), (2020, 1)]
    assert rows.loc[rows["season"] == 2020, "week"].max() == 2


def test_a_backup_lowers_a_team_and_the_usual_passer_does_not() -> None:
    passers = pd.DataFrame(
        {
            "team": ["A", "B", "B"],
            "passer": ["star", "starter", "backup"],
            "dropbacks": [400, 300, 100],
            "epa": [100.0, 30.0, -20.0],
            "weight": 1.0,
        }
    )
    values = passer_values(passers)
    assert values["star"] == pytest.approx((100 + 100 * NEWCOMER_EPA) / 500)
    usual = usual_passing(passers, values)
    starters = pd.Series(["star", "newcomer", "starter", "backup", None])
    teams = pd.Series(["A", "A", "B", "B", "B"])
    change = passer_change(starters, teams, values, usual)
    assert change[0] == pytest.approx(0)
    assert change[1] == pytest.approx(NEWCOMER_EPA - values["star"])
    assert change[3] < 0 < change[2]
    # Nobody listed yet
    assert change[4] == 0


def test_the_margin_never_names_another_winner(league: Tables) -> None:
    games = game_inputs(league)
    predictor = train(games, OPTIONS["quarterback"])
    predicted = predictor.predict(games)
    assert ((predicted["chance"] > 0.5) == (predicted["points"] > 0)).all()
    reasons = predictor.reasons(games)
    assert list(reasons) == ["home_edge", "points_edge", "passer_edge"]
    assert predicted["points"].to_numpy() == pytest.approx(reasons.sum(axis=1).to_numpy())
    assert predicted["chance"].between(0, 1).all()


def test_weights_are_points_and_equal_teams_are_even() -> None:
    """Made with 2.5 points for the home team and 1 for each point of rating."""
    rng = np.random.default_rng(5)
    edges = rng.normal(0, 6, 2000)
    games = pd.DataFrame({"home_edge": 1, "points_edge": edges})
    games["margin"] = 2.5 + edges + rng.normal(0, 13, 2000)
    predictor = train(games, OPTIONS["points"])
    worth = predictor.points_per_input()
    assert worth["home_edge"] == pytest.approx(2.5, abs=0.8)
    assert worth["points_edge"] == pytest.approx(1, abs=0.15)

    neutral = pd.DataFrame({"home_edge": [0, 0, 0], "points_edge": [0, 6, -6]})
    predicted = predictor.predict(neutral)
    assert predicted.loc[0].tolist() == pytest.approx([0.5, 0])
    # Which team is called the home team makes no difference there
    assert predicted["chance"][1] + predicted["chance"][2] == pytest.approx(1)


def test_a_fair_comparison_learns_from_the_same_games(league: Tables) -> None:
    games = game_inputs(league).assign(
        only_later=lambda rows: rows["season"].where(rows["season"] > 2018)
    )
    later = games[games["season"] > 2018]
    limited = Option("", OPTIONS["points"].inputs, rows_with=("only_later",))
    expected = train(later, OPTIONS["points"]).predict(later)
    pd.testing.assert_frame_equal(train(games, limited).predict(later), expected)


def test_the_next_games_are_the_unplayed_ones_of_the_first_open_week(league: Tables) -> None:
    """One game of week 9 is still to come, and all of week 10."""
    open_games = league.games.query("season == 2020 and week >= 9").iloc[3:]
    games = league.games.assign(margin=league.games["margin"].astype(float))
    games.loc[open_games.index, "margin"] = np.nan
    inputs = game_inputs(league._replace(games=games))
    coming = next_games(inputs, OPTIONS["quarterback"])
    assert coming["game_id"].tolist() == [open_games["game_id"].iloc[0]]
    reasons = coming.filter(like="because_of_").sum(axis=1)
    assert reasons.to_numpy() == pytest.approx(coming["points"].to_numpy())
    # The rest of that week is over, and must not count for a game in the same week
    before_week_9 = with_other_results(league, (2020, 9), (2020, 10))
    expected = (
        week_inputs(before_week_9, 2020, 9).set_index("game_id").loc[coming["game_id"], EDGES]
    )
    pd.testing.assert_frame_equal(coming.set_index("game_id")[EDGES], expected)


def test_games_are_listed_with_what_was_known_before_kickoff(schedule: pd.DataFrame) -> None:
    games = load_games(schedule, "2026-12-26").set_index("game_id")
    assert games.index.is_unique and set(games["home"]) | set(games["away"]) == TEAMS
    # Prices of -183 and +153: 183 / 283 = 64.7% and 100 / 253 = 39.5%, together 104.2%
    christmas = games.loc["2026_16_GB_CHI"]
    assert christmas["line_chance"] == pytest.approx(0.6466 / (0.6466 + 0.3953), abs=0.001)
    assert (christmas["line_points"], christmas["margin"]) == (3.5, 2)
    assert christmas["rest_edge"] == 1
    # Not played yet, so nothing but a line
    assert pd.isna(games.loc["2026_16_CIN_IND", "margin"])
    assert games.loc["2025_22_SEA_NE", "home_edge"] == 0
    assert games.loc["2015_01_SEA_STL", "home"] == "LA"


def test_plays_count_as_in_the_team_stats(
    con_2026: duckdb.DuckDBPyConnection, games_2026: pd.DataFrame
) -> None:
    offense = run_sql(con_2026, "predictor_offense").query("week <= 15")
    key = ["game_id", "off"]
    both = games_2026.merge(offense, on=key, suffixes=("", "_predictor"), validate="1:1")
    assert len(both) == len(games_2026) == len(offense)
    for column in ("def", "home", "plays"):
        assert (both[column] == both[f"{column}_predictor"]).all()
    assert both["epa_sum_predictor"].to_numpy() == pytest.approx(both["epa_sum"].to_numpy())

    passers = run_sql(con_2026, "predictor_passers").query("week <= 15")
    assert not passers.duplicated(["game_id", "team", "passer"]).any()
    assert passers["dropbacks"].sum() == pytest.approx(games_2026["dropbacks"].sum(), rel=0.001)


def predictions(rows: list[tuple]) -> pd.DataFrame:
    """A small set of predictions to score by hand."""
    columns = ["method", "chance", "points", "margin"]
    return pd.DataFrame(rows, columns=columns).assign(
        season=2025, game_id=lambda table: table.groupby("method").cumcount()
    )


def test_scores_match_a_hand_count() -> None:
    table = predictions(
        [("ours", 0.8, 6, 10), ("ours", 0.6, 3, -4), ("ours", 0.5, 0, 7), ("ours", 0.7, 4, 0)]
    )
    scores = misses(table)
    # A 50% call is half right, and the tie counts only for the margin
    assert scores["accuracy"].tolist()[:3] == [1, 0, 0.5]
    assert scores.loc[3, ["accuracy", "log_loss", "brier"]].isna().all()
    assert scores["log_loss"].tolist()[:2] == pytest.approx([-np.log(0.8), -np.log(0.4)])
    assert scores["brier"].tolist()[:2] == pytest.approx([0.04, 0.36])
    assert scores["points_missed"].tolist() == [4, 7, 7, 4]
    overall = by_season(table).query("season == 'all'").iloc[0]
    assert overall["accuracy"] == pytest.approx(0.5)
    assert (overall["points_missed"], overall["games"]) == (5.5, 4)


def test_ranges_hold_the_average_and_compare_the_same_games() -> None:
    margins = np.random.default_rng(3).normal(3, 13, 300).round()
    table = predictions(
        [(name, 0.6, 3, margin) for name in ("points", "home_team") for margin in margins]
    )
    result = ranges(table, draws=200).set_index(["method", "measure", "against"])
    own = result.loc[("points", "points_missed", None)]
    assert own["low"] < own["value"] < own["high"]
    # Two methods that say the same differ by nothing in every draw
    assert (result.loc[("points", "log_loss", "home_team")] == 0).all()


def test_disagreements_count_games_with_different_winners() -> None:
    rows = [("points", 0.6, 9), ("points", 0.4, 9), ("points", 0.7, -2), ("points", 0.6, 0)]
    line = [("betting_line", 0.3, 9), ("betting_line", 0.3, 9), ("betting_line", 0.4, -2)]
    table = predictions(
        [(m, chance, 0, margin) for m, chance, margin in [*rows, *line, ("betting_line", 0.4, 0)]]
    )
    # The first is ours, the third is the line's, and nobody was right about the tie
    assert disagreements(table, "points") == {"games": 2, "right": 0.5}
    # In a real season the games are in order of date, not of name
    later_first = table.sort_values("game_id", ascending=False, kind="stable")
    assert disagreements(later_first, "points") == {"games": 2, "right": 0.5}


def test_situations_find_the_hard_games() -> None:
    games = pd.DataFrame(
        [
            (2024, 2, "REG", 0.0, 0.0),
            (2024, 10, "REG", 0.01, -0.08),
            (2024, 11, "REG", 0.0, 0.02),
            (2024, 18, "REG", 0.0, 0.0),
            (2024, 22, "SB", 0.0, 0.0),
            # A season in progress: week 16 is only the latest so far
            (2025, 16, "REG", 0.0, 0.0),
        ],
        columns=["season", "week", "game_type", "home_passer_change", "away_passer_change"],
    ).assign(method="points", chance=0.6, points=3.0, margin=7)
    found = situations(games).set_index("situation")["games"].to_dict()
    assert found == {
        "Weeks 1 to 4": 1,
        "Last week of the regular season": 1,
        "Playoffs": 1,
        "A clearly weaker passer than usual starts": 1,
        "All other games": 2,
    }


def test_calibration_counts_the_favorite_on_either_side() -> None:
    # 72% for the home team twice, then 72% for the away team twice: three of four came true
    rows = [
        ("ours", 0.72, 5, 3),
        ("ours", 0.72, 5, -3),
        ("ours", 0.28, -5, -8),
        ("ours", 0.28, -5, -1),
    ]
    table = calibration(predictions([*rows, ("ours", 0.72, 5, 0)]))
    assert len(table) == 1
    assert table.loc[0, "group"] == "[0.7, 0.75)"
    assert table.loc[0, "games"] == 4
    assert table.loc[0, "expected"] == pytest.approx(0.72)
    assert table.loc[0, "happened"] == pytest.approx(0.75)
