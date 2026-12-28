"""Divisions are in the league's order, tiebreakers included."""

import duckdb
import pandas as pd
import pytest

from pipeline.standings import division_ranks
from pipeline.tables import run_sql


@pytest.mark.parametrize(
    ("season", "division", "order"),
    [
        # Jaguars and Colts were both 9-8. The Jaguars won both of their games
        (2023, "AFC South", ["HOU", "JAX", "IND", "TEN"]),
        # Rams and Seahawks were both 10-7 and split everything up to the teams they beat
        (2024, "NFC West", ["LA", "SEA", "ARI", "SF"]),
        # Panthers, Saints and Falcons were all 7-10
        (2022, "NFC South", ["TB", "CAR", "NO", "ATL"]),
    ],
)
def test_level_teams_finish_as_they_did_in_the_published_standings(
    schedule: pd.DataFrame, teams: pd.DataFrame, season: int, division: str, order: list[str]
) -> None:
    with duckdb.connect() as con:
        con.register("schedule", schedule)
        results = run_sql(con, "team_results", season=season, today=f"{season + 1}-03-01")
    finished = results[(results["game_type"] == "REG") & results["result"].notna()]

    ranks = division_ranks(finished, teams)

    assert sorted(teams.index[teams["division"] == division], key=ranks.get) == order


def test_every_division_has_places_one_to_four(
    results_2026: pd.DataFrame, teams: pd.DataFrame
) -> None:
    ranks = pd.Series(division_ranks(results_2026[results_2026["result"].notna()], teams))
    assert ranks.groupby(teams["division"]).apply(sorted).tolist() == [[1, 2, 3, 4]] * 8


def test_points_decide_when_teams_have_nothing_else_to_compare() -> None:
    """After week 1, two winners may have no opponent, division game or beaten team in common."""
    teams = pd.DataFrame(
        {
            "division": ["East", "East", "West", "West"],
            "conference": ["A", "A", "B", "B"],
        },
        index=["AAA", "BBB", "CCC", "DDD"],
    )
    results = pd.DataFrame(
        [
            ("AAA", "CCC", "W", 20, 17),
            ("CCC", "AAA", "L", 17, 20),
            ("BBB", "DDD", "W", 31, 10),
            ("DDD", "BBB", "L", 10, 31),
        ],
        columns=["team", "opponent", "result", "points", "opponent_points"],
    )
    assert division_ranks(results, teams) == {"BBB": 1, "AAA": 2, "CCC": 1, "DDD": 2}
