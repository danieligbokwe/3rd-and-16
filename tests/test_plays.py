"""Known-answer and data checks on the trimmed play-by-play."""

import duckdb
import pandas as pd
import pytest

from pipeline.checks import find_problems
from pipeline.season import SeasonState
from pipeline.tables import run_sql

# Published top five for EPA per play, 2026 weeks 1 to 15, 100+ plays
KNOWN_QBS = [
    ("B.Purdy", 405, 0.309),
    ("L.Jackson", 102, 0.301),
    ("J.Goff", 482, 0.181),
    ("J.Burrow", 541, 0.171),
    ("D.Prescott", 525, 0.146),
]
WEEK_15 = SeasonState(2026, 15, "in_season")


def test_qb_leaderboard_matches_published_numbers(con_2026: duckdb.DuckDBPyConnection) -> None:
    top = run_sql(con_2026, "qb_leaderboard", through_week=15, min_plays=100).head(5)
    names, plays, epa = zip(*KNOWN_QBS, strict=True)
    assert tuple(top["player"]) == names
    # League stat corrections can move these slightly after the fact
    assert list(top["plays"]) == pytest.approx(plays, abs=3)
    assert list(top["epa_per_play"]) == pytest.approx(epa, abs=0.005)


def test_real_season_passes_the_checks(
    con_2026: duckdb.DuckDBPyConnection, schedule: pd.DataFrame
) -> None:
    assert find_problems(con_2026, schedule, WEEK_15) == []


def test_checks_catch_bad_data(con_2026: duckdb.DuckDBPyConnection, schedule: pd.DataFrame) -> None:
    plays = con_2026.sql("select * from plays").df()
    broken = pd.concat([plays[plays["game_id"] != "2026_15_NE_KC"], plays.head(1)])
    broken.loc[broken["home_team"] == "LV", "home_team"] = "OAK"

    con = duckdb.connect()
    con.register("plays", broken)
    problems = find_problems(con, schedule, WEEK_15)
    assert problems == [
        "Finished games with no plays: ['2026_15_NE_KC']",
        "Duplicate plays: 1",
        "Unknown team codes: ['OAK']",
    ]
