"""Each team's chance in the next games to be played.

An option learns from finished seasons only, so its weights stay the same all season long.

Reads: the tables in data.py.
Run:   uv run python -m models.game_predictor.upcoming [option]
"""

import sys
from collections.abc import Callable

import pandas as pd

from models.game_predictor.backtest import unit_edge_maker
from models.game_predictor.data import load_tables
from models.game_predictor.inputs import game_inputs
from models.game_predictor.model import OPTIONS, Option, train
from pipeline.download import load_schedule
from pipeline.season import today_eastern


def next_games(
    games: pd.DataFrame,
    option: Option,
    add_units: Callable[[pd.DataFrame, int], pd.DataFrame] | None = None,
) -> pd.DataFrame:
    """Predict the games without a result in the first week that still has some.

    Args:
        games: Every game with its inputs, from game_inputs.
        option: What to look at.
        add_units: Adds the edges in our unit scores, if the option looks at them.

    Returns:
        The columns of games, the home team's chance, the points it should win by, and what each
        input adds to those points, as in because_of_points_edge. A game in the table may have
        started already, so this is not a saved prediction.
    """
    waiting = games[games["margin"].isna()]
    season, week = min(zip(waiting["season"], waiting["week"], strict=True))
    if add_units:
        games = add_units(games, season)
    predictor = train(games[games["season"] < season], option)
    coming = games.loc[waiting.index].query("season == @season and week == @week")
    reasons = predictor.reasons(coming).add_prefix("because_of_")
    return coming.join(predictor.predict(coming)).join(reasons)


def main(option: Option) -> None:
    """Print each team's chance in the next games."""
    tables = load_tables(load_schedule(), today_eastern())
    add_units = unit_edge_maker(tables) if option.uses_units else None
    table = next_games(game_inputs(tables), option, add_units)
    known = ["gameday", "gametime", "away", "home", "line_chance", "line_points"]
    reasons = [name for name in table if name.startswith("because_of_")]
    print(table[[*known, "chance", "points", *reasons]].round(2).to_string(index=False))


if __name__ == "__main__":
    main(OPTIONS[sys.argv[1] if len(sys.argv) > 1 else "quarterback"])
