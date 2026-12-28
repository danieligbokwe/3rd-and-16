"""Player data that is late, damaged or does not add up stops the update."""

import copy
from collections.abc import Callable

import duckdb
import pandas as pd
import pytest

from pipeline.checks import find_page_problems, find_player_problems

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
    """Games of week 16 and later are in the plays, but not in the player tables given here."""
    assert tables["plays"]["week"].max() > 15
    assert problems(tables) == []


def test_real_pages_pass(players_2026: dict, pages_2026: dict) -> None:
    assert find_page_problems(players_2026, pages_2026) == []


def lose_a_split(page: dict) -> None:
    page["splits"]["passing"] = [
        row for row in page["splits"]["passing"] if row["key"] != "second_down"
    ]


def lose_every_split(page: dict) -> None:
    del page["splits"]["rushing"]


def change_a_split(page: dict) -> None:
    page["splits"]["passing"][0]["yards"] += 1


def lose_this_season(page: dict) -> None:
    del page["career"]["seasons"][0]


def change_this_season(page: dict) -> None:
    page["career"]["seasons"][0]["passing"]["yards"] += 1


def change_a_percentile(page: dict) -> None:
    page["compare"]["stats"][0]["percentile"] = 101


def lose_a_percentile(page: dict) -> None:
    page["compare"]["stats"][0]["percentile"] = None


@pytest.mark.parametrize(
    ("damage", "message"),
    [
        (lose_a_split, "Player pages that differ from the season: 6, first Joe Burrow passing"),
        (lose_every_split, "Player pages that differ from the season: 12, first Joe Burrow rush"),
        (change_a_split, "from the season: 1, first Joe Burrow passing yards 4017 and 4016"),
        (lose_this_season, "first Joe Burrow games 8 and 14"),
        (change_this_season, "from the season: 1, first Joe Burrow passing yards 4017 and 4016"),
        (change_a_percentile, "Percentiles that are not from 0 to 100: 1"),
        (lose_a_percentile, "Percentiles that are not from 0 to 100: 1"),
    ],
)
def test_one_wrong_page_is_caught(
    players_2026: dict, pages_2026: dict, damage: Callable, message: str
) -> None:
    burrow = "00-0036442"
    pages = pages_2026 | {"players": dict(pages_2026["players"])}
    pages["players"][burrow] = copy.deepcopy(pages["players"][burrow])
    damage(pages["players"][burrow])
    found = find_page_problems(players_2026, pages)
    assert len(found) == 1
    assert message in found[0]


def test_a_damaged_past_season_is_caught(players_2026: dict, pages_2026: dict) -> None:
    """An empty file for 2019. The snap counts still say who played."""
    boards = {"passing", "rushing", "receiving", "defense"}
    pages = copy.deepcopy(pages_2026)
    for page in pages["players"].values():
        for season in page["career"]["seasons"]:
            if season["season"] == 2019:
                for board in boards & season.keys():
                    del season[board]
    assert find_page_problems(players_2026, pages) == [
        "Seasons without numbers in any career: [2019]"
    ]


def test_missing_facts_are_caught(players_2026: dict, pages_2026: dict) -> None:
    """One player in fifty without a birth date is more than can be left blank."""
    pages = copy.deepcopy(pages_2026)
    blank = list(pages["players"].values())[::50]
    for page in blank:
        page["born"] = None
    assert find_page_problems(players_2026, pages) == [
        f"Players without a birth date or first season: {len(blank)}"
    ]


def test_lost_positions_are_caught(players_2026: dict, pages_2026: dict) -> None:
    """The source renames a position, so that nobody plays it any more."""
    groups = pages_2026["groups"] | {"S": pages_2026["groups"]["S"] | {"size": 0}}
    assert find_page_problems(players_2026, pages_2026 | {"groups": groups}) == [
        "Positions without 15 to 130 players to compare: {'S': 0}"
    ]
