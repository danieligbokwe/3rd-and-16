"""A player file that is late, damaged or out of step with the plays stops the update."""

import duckdb
import pandas as pd
import pytest

from pipeline.checks import find_player_problems

GAME = "2026_15_NE_KC"
# What the checks read from the plays
COLUMNS = """
    game_id, week, season_type, posteam, defteam, two_point_attempt, pass_attempt, sack,
    complete_pass, passing_yards, pass_touchdown, interception, rush_attempt, rushing_yards,
    lateral_rushing_yards, rush_touchdown, receiver_player_id
"""


@pytest.fixture(scope="module")
def tables(
    con_2026: duckdb.DuckDBPyConnection, games_2026: pd.DataFrame, player_games_2026: pd.DataFrame
) -> dict[str, pd.DataFrame]:
    """The real tables the checks read, 2026 weeks 1 to 15."""
    return {
        "plays": con_2026.sql(f"select {COLUMNS} from plays").df(),
        "team_games": games_2026,
        "player_games": player_games_2026,
        "roster": con_2026.sql("select gsis_id from roster").df(),
    }


def problems(tables: dict[str, pd.DataFrame], **changed: pd.DataFrame) -> list[str]:
    """What the checks say when some of the tables are replaced."""
    with duckdb.connect() as con:
        for name, table in (tables | changed).items():
            con.register(name, table)
        return find_player_problems(con, 15)


@pytest.fixture
def games(tables: dict[str, pd.DataFrame]) -> pd.DataFrame:
    """A copy of player_games to damage."""
    return tables["player_games"].copy()


def test_real_data_passes(tables: dict[str, pd.DataFrame]) -> None:
    assert problems(tables) == []


def test_a_file_that_is_a_day_behind_is_caught(tables: dict, games: pd.DataFrame) -> None:
    """The plays have the last game of the week, and the box scores do not yet."""
    late = games["game_id"] == GAME
    assert problems(tables, player_games=games[~late | ~games["in_box_score"]]) == [
        f"Finished games with no player stats for one or both teams: ['{GAME}']"
    ]
    # One team is enough
    one_team = games[~(late & (games["team"] == "KC"))]
    assert problems(tables, player_games=one_team) == [
        f"Finished games with no player stats for one or both teams: ['{GAME}']",
        f"Finished games with no snap counts for one or both teams: ['{GAME}']",
    ]


def test_late_snap_counts_are_caught(tables: dict, games: pd.DataFrame) -> None:
    games.loc[games["game_id"] == GAME, "snap_share"] = None
    assert problems(tables, player_games=games) == [
        f"Finished games with no snap counts for one or both teams: ['{GAME}']"
    ]


def test_scattered_missing_snap_counts_are_caught(tables: dict, games: pd.DataFrame) -> None:
    """Every team still has counts, but one player in twenty lost theirs."""
    games.loc[games.index[::20], "snap_share"] = None
    found = problems(tables, player_games=games)
    assert len(found) == 1 and found[0].startswith("Player games that have no snap count: ")


def test_a_player_listed_twice_is_caught(tables: dict, games: pd.DataFrame) -> None:
    twice = pd.concat([games, games.head(1)])
    assert problems(tables, player_games=twice)[0] == "Players listed twice in a game: 1"


def test_a_damaged_roster_is_caught(tables: dict) -> None:
    half = tables["roster"].iloc[::2]
    found = problems(tables, roster=half)
    assert len(found) == 1 and found[0].startswith("Player games that are not on the roster: ")


@pytest.mark.parametrize(
    ("stat", "change", "stops"),
    [
        ("passing_yards", 1, True),
        ("rushing_yards", 1, True),
        ("receiving_catches", 1, True),
        ("defense_interceptions", 1, True),
        # A catch and its throw can be a yard apart in the source
        ("receiving_yards", 1, False),
        ("receiving_yards", 2, True),
        # A sack can belong to a team and to no player, but never the other way around
        ("defense_sacks", -2, False),
        ("defense_sacks", -3, True),
        ("defense_sacks", 1, True),
    ],
)
def test_totals_must_match_the_plays(
    tables: dict, games: pd.DataFrame, stat: str, change: float, stops: bool
) -> None:
    """One changed number is enough, as when only one of the files has a stat correction."""
    # Both sources have five sacks and the same yards for Denver that day
    team = games[(games["game_id"] == "2026_15_DEN_LV") & (games["team"] == "DEN")]
    player = team[stat].idxmax()
    games[stat] = games[stat].astype(float)
    games.loc[player, stat] += change
    found = problems(tables, player_games=games)
    assert bool(found) == stops
    if stops:
        message = "Totals that differ between players and plays: 1, first 2026_15_DEN_LV DEN "
        assert found[0].startswith(message + stat)


def test_games_after_the_last_finished_week_are_ignored(tables: dict) -> None:
    """Some of week 16 has been played, so the plays hold games the players do not."""
    assert tables["plays"]["week"].max() == 16
    assert problems(tables) == []
