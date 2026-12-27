"""Player totals match official numbers, and players.json ranks them fairly (D-014)."""

from pathlib import Path

import duckdb
import pandas as pd
import pytest

from pipeline.download import PlayerFiles
from pipeline.players import (
    BOARDS,
    GAME_STATS,
    LEADERS,
    all_players,
    best_first,
    board_ranks,
    main_stat,
    minimum_so_far,
    player_slug,
    qualified,
)
from pipeline.tables import add_player_games, connect, player_stats, plays_path, run_sql
from tests.conftest import DAY_AFTER_WEEK_15

# Final 2024 numbers. Each one led the league.
LEADERS_2024 = [
    ("Joe Burrow", "passing_yards", 4918),
    ("Joe Burrow", "passing_touchdowns", 43),
    ("Saquon Barkley", "rushing_yards", 2005),
    ("Ja'Marr Chase", "receiving_yards", 1708),
    ("Ja'Marr Chase", "receiving_catches", 127),
    ("Ja'Marr Chase", "receiving_touchdowns", 17),
    ("Trey Hendrickson", "defense_sacks", 17.5),
    ("Kerby Joseph", "defense_interceptions", 9),
    ("Zaire Franklin", "defense_tackles", 173),
]
# Final 2024 games played. Box scores alone miss games in which a player had no numbers.
GAMES_2024 = [("T.J. Watt", 17), ("Myles Garrett", 17), ("Joe Burrow", 17), ("Saquon Barkley", 16)]
# Published leaders, 2026 weeks 1 to 15
LEADERS_2026 = [
    ("passing", "Joe Burrow", 4016),
    ("rushing", "Jahmyr Gibbs", 1470),
    ("receiving", "Jaxon Smith-Njigba", 1613),
    ("defense", "Boye Mafe", 13.5),
]


@pytest.fixture(scope="module")
def data(players_2026: dict) -> dict:
    return players_2026


@pytest.fixture(scope="module")
def by_name(data: dict) -> dict[str, dict]:
    return {player["name"]: player for player in data["players"].values()}


def replay(
    files: PlayerFiles, week: int, today: str = DAY_AFTER_WEEK_15
) -> tuple[pd.DataFrame, pd.DataFrame]:
    """player_stats and player_games as they stood after a week of 2026."""
    with connect(plays_path(2026)) as con:
        add_player_games(con, files, week)
        return player_stats(con, week, today), con.sql("from player_games").df()


@pytest.mark.parametrize(("name", "stat", "value"), LEADERS_2024)
def test_a_finished_season_matches_the_final_numbers(
    player_stats_2024: pd.DataFrame, name: str, stat: str, value: float
) -> None:
    stats = player_stats_2024.set_index("name")[stat]
    assert stats[name] == value == stats.max()


@pytest.mark.parametrize(("name", "games"), GAMES_2024)
def test_games_without_numbers_count(
    player_stats_2024: pd.DataFrame, name: str, games: int
) -> None:
    assert player_stats_2024.set_index("name").loc[name, "games"] == games


@pytest.mark.parametrize(("board", "name", "value"), LEADERS_2026)
def test_this_season_has_the_right_leaders(data: dict, board: str, name: str, value: float) -> None:
    first = next(row for row in data["leaders"] if row["board"] == board)["players"][0]
    assert data["players"][first["id"]]["name"] == name
    # League stat corrections can move this slightly after the fact
    assert first["value"] == pytest.approx(value, rel=0.01)
    assert first["rank"] == 1


def test_fields_are_those_the_site_reads(data: dict) -> None:
    """Renaming a field breaks pages, so this changes only together with the site."""
    assert list(data) == ["season", "through_week", "boards", "leaders", "week_best", "players"]
    assert (data["season"], data["through_week"]) == (2026, 15)
    for board in data["boards"]:
        assert list(board) == ["key", "minimum", "stats", "players"]
        assert board["stats"] == list(BOARDS[board["key"]].stats)
    assert [(row["board"], row["stat"], len(row["players"])) for row in data["leaders"]] == [
        (board, stat, 5) for board, stats in LEADERS.items() for stat in stats
    ]
    assert [(row["board"], row["stat"], len(row["players"])) for row in data["week_best"]] == [
        (board, main_stat(board), 3) for board in BOARDS
    ]
    game_fields = {
        "passing": "completions attempts yards touchdowns interceptions epa_per_play "
        "sacks_taken cpoe",
        "rushing": "carries yards touchdowns epa_per_carry first_downs runs_of_20",
        "receiving": "targets catches yards touchdowns epa_per_target "
        "yards_after_catch catches_of_20",
        "defense": "tackles sacks interceptions passes_defended "
        "tackles_for_loss qb_hits forced_fumbles",
    }
    for player in data["players"].values():
        assert " ".join(player) == (
            "slug name team number position height weight age college years games stats weeks"
        )
        assert len(player["weeks"]) == player["games"]
        for board, line in player["stats"].items():
            assert list(line) == ["qualified", *BOARDS[board].stats]
        for game in player["weeks"]:
            assert list(game)[:7] == (
                "week team opponent home points opponent_points snap_share".split()
            )
            for board in list(game)[7:]:
                assert board in player["stats"]
                assert " ".join(game[board]) == game_fields[board]


def test_every_number_of_the_season_has_its_weeks(data: dict) -> None:
    """The small bars under each number show all of its games, and add up to it."""
    divided_by_the_site = {
        *("completion_rate", "yards_per_attempt", "yards_per_carry", "yards_per_catch")
    }
    averages = {"cpoe", "epa_per_play", "epa_per_carry", "epa_per_target"}
    for board, stats in GAME_STATS.items():
        assert BOARDS[board].stats.keys() - set(stats) <= divided_by_the_site
    for player in data["players"].values():
        for board, season in player["stats"].items():
            games = [game[board] for game in player["weeks"] if board in game]
            for stat in set(GAME_STATS[board]) - averages:
                total = sum(game[stat] for game in games)
                assert total == season[stat]["value"], (player["name"], board, stat)


def test_full_lists_hold_those_who_qualify_best_first(data: dict) -> None:
    now = {board["key"]: board["minimum"] and board["minimum"]["now"] for board in data["boards"]}
    assert now == {"passing": 196, "rushing": 88, "receiving": 27, "defense": None}
    for board in data["boards"]:
        lines = [data["players"][player]["stats"][board["key"]] for player in board["players"]]
        ranks = [line[board["stats"][0]]["rank"] for line in lines]
        assert ranks == sorted(ranks)
        if board["minimum"]:
            assert all(line["qualified"] for line in lines)
            assert (
                min(line[board["minimum"]["stat"]]["value"] for line in lines) >= now[board["key"]]
            )
        else:
            assert all(line["qualified"] is None for line in lines)


def test_rates_are_ranked_only_among_those_who_qualify(by_name: dict) -> None:
    runs = by_name["Joe Burrow"]["stats"]["rushing"]
    assert runs["qualified"] is False
    assert runs["yards"]["rank"] is not None
    assert runs["yards_per_carry"]["value"] is not None and runs["yards_per_carry"]["rank"] is None


def test_the_minimum_follows_each_teams_games() -> None:
    """After a bye week, a player needs less than one whose team has played every week."""
    stats = pd.DataFrame({"passing_attempts": [126, 126, 140], "team_games": [9, 10, 10]})
    assert qualified(stats, "passing").tolist() == [True, False, True]
    assert minimum_so_far(stats, "passing") == {"stat": "attempts", "per_team_game": 14, "now": 140}


def test_level_players_share_a_place_and_the_main_stat_orders_them() -> None:
    table = pd.DataFrame(
        {
            "name": ["Zed", "Abe", "Moe", "Cal", "Bob"],
            "defense_sacks": [1.0, 0.0, 2.0, 2.0, 2.0],
            "defense_interceptions": [5, 5, 5, 4, 4],
        },
        index=list("zamcb"),
    )
    ranks = board_ranks(table, "defense", table["name"].notna())
    assert ranks["interceptions"].tolist() == [1, 1, 1, 4, 4]
    # Moe has the most sacks of those level at five. Bob and Cal are level on everything
    assert best_first(ranks, table["name"], "interceptions") == list("mzabc")


def test_fewer_is_better_for_interceptions_thrown(data: dict) -> None:
    passing = data["boards"][0]
    lines = [data["players"][player]["stats"]["passing"] for player in passing["players"]]
    fewest = min(lines, key=lambda line: line["interceptions"]["value"])
    assert fewest["interceptions"]["rank"] == 1


def test_a_two_way_player_has_both_sides(by_name: dict) -> None:
    hunter = by_name["Travis Hunter"]
    assert list(hunter["stats"]) == ["rushing", "receiving", "defense"]
    assert hunter["stats"]["defense"]["interceptions"]["value"] == 5
    assert hunter["stats"]["receiving"]["catches"]["value"] == 12
    assert any("receiving" in game and "defense" in game for game in hunter["weeks"])


def test_a_player_with_two_teams_keeps_all_his_games(by_name: dict) -> None:
    cousins = by_name["Kirk Cousins"]
    teams = [game["team"] for game in cousins["weeks"]]
    assert teams == ["LV"] * 9 + ["MIN"] * 6
    assert cousins["team"] == "MIN"
    yards = sum(game["passing"]["yards"] for game in cousins["weeks"] if "passing" in game)
    assert yards == cousins["stats"]["passing"]["yards"]["value"]


def test_a_game_without_numbers_is_still_a_game(by_name: dict) -> None:
    # Sutton was on the field for half the plays and nobody threw to him
    game = next(game for game in by_name["Courtland Sutton"]["weeks"] if game["week"] == 13)
    assert game["snap_share"] == 52
    assert "receiving" not in game
    # A defender's game without numbers is a true zero
    game = next(game for game in by_name["Will Anderson Jr."]["weeks"] if game["week"] == 12)
    assert set(game["defense"].values()) == {0}


def test_yards_after_a_lateral_count_but_make_nobody_a_receiver(
    by_name: dict, player_stats_2026: pd.DataFrame
) -> None:
    samuel = next(game for game in by_name["Deebo Samuel Sr."]["weeks"] if game["week"] == 3)
    assert samuel["receiving"] == {
        "targets": 0,
        "catches": 0,
        "yards": 80,
        "touchdowns": 1,
        "epa_per_target": None,
        "yards_after_catch": 80,
        # The source counts every gain of 20 yards, also this one without a catch
        "catches_of_20": 1,
    }
    # Goff took a lateral for three yards, and Flowers was once sacked on a trick play
    stats = player_stats_2026.set_index("name")
    assert pd.isna(stats.loc["Jared Goff", "receiving_yards"])
    assert pd.isna(stats.loc["Zay Flowers", "passing_sacks_taken"])


def test_plays_add_up_to_the_official_lines(
    con_2026: duckdb.DuckDBPyConnection, player_games_2026: pd.DataFrame
) -> None:
    """The plays behind each player's EPA are the ones in their box score."""
    counts = [
        *(f"passing_{stat}" for stat in "attempts completions yards touchdowns".split()),
        *("passing_interceptions", "passing_sacks_taken"),
        *("rushing_carries", "rushing_yards", "rushing_touchdowns"),
        *("receiving_targets", "receiving_catches", "receiving_touchdowns"),
    ]
    keys = ["player_id", "game_id"]
    plays = con_2026.sql("from player_plays").df().groupby(keys)[counts].sum()
    official = player_games_2026.set_index(keys)[counts].fillna(0)
    pd.testing.assert_frame_equal(
        plays, official.loc[plays.index], check_dtype=False, check_index_type=False
    )
    assert official.drop(plays.index).sum().sum() == 0


def test_passers_averages_are_the_same_everywhere(
    con_2026: duckdb.DuckDBPyConnection, player_games_2026: pd.DataFrame
) -> None:
    """player_plays feeds the weekly numbers, and qb_leaderboard the season's."""
    assert len(player_games_2026)
    leaderboard = run_sql(con_2026, "qb_leaderboard", through_week=15, min_plays=1)
    plays = con_2026.sql(
        "select player_id, avg(passing_epa) as epa, count(passing_epa) as plays, "
        "avg(passing_cpoe) as cpoe "
        "from player_plays where board = 'passing' group by player_id having count(passing_epa) > 0"
    ).df()
    both = leaderboard.merge(plays, on="player_id", how="outer", validate="one_to_one")
    assert both["epa"].to_numpy() == pytest.approx(both["epa_per_play"].to_numpy())
    assert (both["plays_x"] == both["plays_y"]).all()
    assert both["cpoe_y"].to_numpy() == pytest.approx(both["cpoe_x"].to_numpy(), nan_ok=True)


def test_after_week_1_nobody_is_listed_for_nothing(
    player_files_2026: PlayerFiles, results_2026: pd.DataFrame
) -> None:
    data = all_players(*replay(player_files_2026, 1), results_2026, 2026, 1)
    assert [board["minimum"] and board["minimum"]["now"] for board in data["boards"]] == [
        14,
        7,
        2,
        None,
    ]
    assert all(len(row["players"]) == 5 for row in data["leaders"])
    # Hundreds of defenders are level at zero sacks, which can still be a high place
    for player in data["boards"][3]["players"]:
        line = data["players"][player]["stats"]["defense"]
        assert any(line[stat]["value"] > 0 for stat in BOARDS["defense"].stats)


def test_facts_are_blank_without_a_roster_row(
    tmp_path: Path, player_files_2026: PlayerFiles, results_2026: pd.DataFrame
) -> None:
    roster = tmp_path / "roster.parquet"
    duckdb.sql(
        "copy (select * replace (if(full_name = 'Jared Goff', 'KC', team) as team) "
        f"from read_parquet('{player_files_2026.roster.as_posix()}') "
        f"where full_name <> 'Joe Burrow') to '{roster.as_posix()}'"
    )
    data = all_players(
        *replay(player_files_2026._replace(roster=roster), 15), results_2026, 2026, 15
    )
    players = {player["name"]: player for player in data["players"].values()}
    burrow = players["Joe Burrow"]
    for fact in ("number", "height", "weight", "age", "college", "years"):
        assert burrow[fact] is None
    assert (burrow["position"], burrow["games"]) == ("QB", 14)
    # On another team's roster since his last game, so his number may have changed
    assert players["Jared Goff"]["number"] is None
    assert players["Jared Goff"]["height"] is not None


@pytest.mark.parametrize(
    ("name", "player_id", "address"),
    [
        ("Ja'Marr Chase", "00-0036900", "jamarr-chase-36900"),
        ("Amon-Ra St. Brown", "00-0036963", "amon-ra-st-brown-36963"),
        ("Kenneth Murray, Jr.", "00-0036441", "kenneth-murray-jr-36441"),
        ("Zoé Example-Núñez", "00-0000007", "zoe-example-nunez-7"),
    ],
)
def test_addresses_are_plain_letters(name: str, player_id: str, address: str) -> None:
    assert player_slug(name, player_id) == address


def test_namesakes_have_their_own_addresses(player_stats_2026: pd.DataFrame) -> None:
    names, ids = player_stats_2026["name"], player_stats_2026["player_id"]
    assert names.duplicated().any()
    slugs = [player_slug(name, player_id) for name, player_id in zip(names, ids, strict=True)]
    assert len(set(slugs)) == len(slugs)
