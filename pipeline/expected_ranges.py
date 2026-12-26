"""Record what finished seasons looked like after each week, so bad data stands out later.

Reads:  plays and team_games for every finished season since 2018.
Writes: pipeline/expected_ranges.csv.
Run:    uv run python -m pipeline.expected_ranges   (once each summer, after the Super Bowl)
"""

import pandas as pd

from models.unit_scores.training import season_to_prepare
from pipeline.checks import AVERAGES, EXPECTED_RANGES
from pipeline.config import FIRST_PRESSURE_SEASON
from pipeline.download import load_schedule
from pipeline.season import season_state, today_eastern
from pipeline.tables import connect, load_team_games, plays_path, run_sql


def expected_ranges(averages: pd.DataFrame) -> pd.DataFrame:
    """The lowest and highest league averages after each week: one row per week.

    Args:
        averages: season_averages for several seasons, stacked.
    """
    weeks = averages.groupby("week")
    table = pd.DataFrame(
        {
            "seasons": weeks.size(),
            "fewest_plays_in_a_game": weeks["fewest_plays_in_a_game"].min(),
        }
    )
    for name in AVERAGES:
        table[f"{name}_low"] = weeks[name].min()
        table[f"{name}_high"] = weeks[name].max()
    return table.round(3).rename_axis("through_week")


def main() -> None:
    """Build the table from every season before the one being prepared."""
    target = season_to_prepare(season_state(load_schedule(), today_eastern()))
    averages = []
    for season in range(FIRST_PRESSURE_SEASON, target):
        games = load_team_games(season)
        with connect(plays_path(season)) as con:
            con.register("team_games", games)
            averages.append(run_sql(con, "season_averages"))
    table = expected_ranges(pd.concat(averages))
    table.to_csv(EXPECTED_RANGES, lineterminator="\n")
    print(table.to_string())


if __name__ == "__main__":
    main()
