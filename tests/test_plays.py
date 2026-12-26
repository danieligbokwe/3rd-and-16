"""Known-answer and data checks on the trimmed play-by-play."""

from pathlib import Path

import duckdb
import pandas as pd
import pytest

from pipeline.checks import AVERAGES, EXPECTED_RANGES, find_problems, find_unusual_numbers
from pipeline.expected_ranges import expected_ranges
from pipeline.season import SeasonState
from pipeline.tables import refuse_repeats, run_sql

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
    ending = (broken["game_id"] == "2026_15_DET_MIN") & (broken["desc"] == "END GAME")
    broken = broken[~ending]

    con = duckdb.connect()
    con.register("plays", broken)
    problems = find_problems(con, schedule, WEEK_15)
    assert problems == [
        "Finished games with no plays: ['2026_15_NE_KC']",
        "Games that stop before the end: ['2026_15_DET_MIN']",
        "Duplicate plays: 1",
        "Unknown team codes: ['OAK']",
    ]


def database(plays: pd.DataFrame, team_games: pd.DataFrame) -> duckdb.DuckDBPyConnection:
    con = duckdb.connect()
    con.register("plays", plays)
    con.register("team_games", team_games)
    return con


@pytest.fixture(scope="module")
def plays_2026(con_2026: duckdb.DuckDBPyConnection) -> pd.DataFrame:
    return con_2026.sql("select * from plays").df()


@pytest.mark.parametrize("week", [1, 5, 10, 15])
def test_real_weeks_look_like_past_seasons(
    plays_2026: pd.DataFrame, games_2026: pd.DataFrame, week: int
) -> None:
    con = database(plays_2026, games_2026[games_2026["week"] <= week])
    assert find_unusual_numbers(con) == []


@pytest.mark.parametrize("quarter", [1, 2, 3, 4])
def test_a_missing_quarter_is_caught(
    plays_2026: pd.DataFrame, games_2026: pd.DataFrame, schedule: pd.DataFrame, quarter: int
) -> None:
    lost = (plays_2026["game_id"] == "2026_15_NE_KC") & (plays_2026["qtr"] == quarter)
    con = database(plays_2026[~lost], games_2026)
    problems = find_problems(con, schedule, WEEK_15)
    assert "Games with part of a quarter missing: ['2026_15_NE_KC']" in problems
    cut_off = "Games that stop before the end: ['2026_15_NE_KC']"
    assert (cut_off in problems) == (quarter == 4)


def test_plays_missing_all_through_a_game_are_caught(
    plays_2026: pd.DataFrame, games_2026: pd.DataFrame
) -> None:
    game = plays_2026[plays_2026["game_id"] == "2026_15_NE_KC"]
    every_other = game.index[::2]
    con = database(plays_2026.drop(every_other), games_2026)
    assert find_unusual_numbers(con) == [
        f"Games with fewer than 122 plays: 2026_15_NE_KC has {len(game) - len(every_other)}"
    ]


def test_a_wrong_final_score_is_caught(
    plays_2026: pd.DataFrame, games_2026: pd.DataFrame, schedule: pd.DataFrame
) -> None:
    game = schedule["game_id"] == "2026_15_NE_KC"
    stuck = schedule.assign(home_score=schedule["home_score"].mask(game, 0))
    assert find_problems(database(plays_2026, games_2026), stuck, WEEK_15) == [
        "Final scores that differ from the schedule: ['2026_15_NE_KC']"
    ]


def test_missing_expected_points_are_caught(
    plays_2026: pd.DataFrame, games_2026: pd.DataFrame, schedule: pd.DataFrame
) -> None:
    game = plays_2026["game_id"] == "2026_15_NE_KC"
    lost = game & plays_2026["play_type"].isin(["pass", "run"]) & plays_2026["epa"].notna()
    con = database(plays_2026.assign(epa=plays_2026["epa"].mask(lost)), games_2026)
    assert find_problems(con, schedule, WEEK_15) == [
        f"Passes and runs with no expected points: {lost.sum()}"
    ]


def test_a_player_listed_twice_in_a_game_is_refused(tmp_path: Path) -> None:
    row = {"game_id": "2026_15_NE_KC", "team": "KC", "pfr_player_id": "MahoPa00"}
    con = duckdb.connect()
    for rows, name in [([row, row | {"team": "NE"}], "good"), ([row, row], "repeated")]:
        con.register(name, pd.DataFrame(rows))
        con.execute(f"copy {name} to '{(tmp_path / name).as_posix()}.parquet'")
    refuse_repeats(con, tmp_path / "good.parquet")
    with pytest.raises(ValueError, match="repeated.parquet lists a player twice in one game, 1"):
        refuse_repeats(con, tmp_path / "repeated.parquet")


def test_a_game_in_progress_is_not_a_problem(
    plays_2026: pd.DataFrame, games_2026: pd.DataFrame
) -> None:
    """Week 11 stands in for this week: it has started, but only 10 weeks are finished."""
    started = plays_2026[plays_2026["week"] <= 11]
    game = started[started["game_id"] == "2026_11_BAL_CAR"]
    con = database(started.drop(game.index[20:]), games_2026[games_2026["week"] <= 10])
    assert find_unusual_numbers(con) == []


def test_a_longer_season_uses_the_last_week_on_record(
    plays_2026: pd.DataFrame, games_2026: pd.DataFrame
) -> None:
    """Moved four weeks later, week 15 becomes week 19, which no season has had yet."""
    con = database(
        plays_2026.assign(week=plays_2026["week"] + 4),
        games_2026.assign(week=games_2026["week"] + 4),
    )
    assert find_unusual_numbers(con) == []


@pytest.mark.parametrize(
    ("column", "change", "average"),
    [
        ("yards", lambda yards: yards * 1.2, "yards_per_play"),
        ("completions", lambda completions: completions * 0, "completion_rate"),
        ("epa_sum", lambda epa: epa + 10, "epa_per_play"),
        ("epa_sum", lambda epa: epa * float("nan"), "epa_per_play"),
        ("pressures", lambda pressures: pressures * 2, "pressure_rate"),
    ],
)
def test_a_broken_column_is_caught(
    plays_2026: pd.DataFrame, games_2026: pd.DataFrame, column: str, change, average: str
) -> None:
    con = database(plays_2026, games_2026.assign(**{column: change(games_2026[column])}))
    problems = find_unusual_numbers(con)
    assert len(problems) == 1 and problems[0].startswith(f"{average} is ")


def test_a_week_with_most_counts_missing_is_late_and_not_uncharted(
    plays_2026: pd.DataFrame, games_2026: pd.DataFrame
) -> None:
    week_15 = games_2026["week"] == 15
    late = games_2026.assign(pass_charted=games_2026["pass_charted"].mask(week_15, 0))
    assert find_unusual_numbers(database(plays_2026, late)) == [
        "Weeks with most pressure counts missing: [15]"
    ]


def test_plays_missing_from_every_game_are_caught(
    plays_2026: pd.DataFrame, games_2026: pd.DataFrame
) -> None:
    """Losing a tenth of each game leaves every game long enough, but not the average."""
    con = database(plays_2026[plays_2026["play_id"] % 10 != 0], games_2026)
    assert any(problem.startswith("plays_per_game is ") for problem in find_unusual_numbers(con))


def test_ranges_hold_the_lowest_and_highest_past_season() -> None:
    seasons = [
        {"week": week, "fewest_plays_in_a_game": fewest, **dict.fromkeys(AVERAGES, average)}
        for week, fewest, average in [(1, 150, 5.0), (2, 140, 6.0), (1, 145, 5.5)]
    ]
    table = expected_ranges(pd.DataFrame(seasons))
    assert list(table["seasons"]) == [2, 1]
    assert list(table["fewest_plays_in_a_game"]) == [145, 140]
    assert list(table["yards_per_play_low"]) == [5.0, 6.0]
    assert list(table["yards_per_play_high"]) == [5.5, 6.0]


def test_saved_ranges_cover_a_full_season() -> None:
    saved = pd.read_csv(EXPECTED_RANGES, index_col="through_week")
    assert list(saved.index) == list(range(1, 19))
    assert saved.notna().all().all()
    for name in AVERAGES:
        assert (saved[f"{name}_low"] < saved[f"{name}_high"]).all()
