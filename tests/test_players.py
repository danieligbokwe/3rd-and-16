"""Player totals match official numbers, and players.json ranks them fairly (D-014, D-026)."""

from pathlib import Path

import duckdb
import pandas as pd
import pytest

from pipeline.config import RAW_DIR
from pipeline.download import PlayerFiles
from pipeline.players import (
    BOARDS,
    GAME_STATS,
    LEADERS,
    all_players,
    best_first,
    board_ranks,
    first_few,
    main_stat,
    minimum_so_far,
    named,
    player_slug,
    qualified,
    season_boards,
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
    """Everyone whose name nobody else has. Two players are called Byron Young."""
    names = [player["name"] for player in data["players"].values()]
    return {
        player["name"]: player
        for player in data["players"].values()
        if names.count(player["name"]) == 1
    }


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
    for row in (*data["leaders"], *data["week_best"]):
        assert list(row) == ["board", "stat", "players", "level"]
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


def test_everyone_who_has_played_has_a_page(data: dict, player_files_2026: PlayerFiles) -> None:
    """Counted from the snap counts alone, and matched on ids because names differ between files."""
    snaps, players = (
        path.as_posix() for path in (player_files_2026.snaps, player_files_2026.players)
    )
    played = duckdb.sql(
        f"select pfr_player_id, any_value(gsis_id), any_value(position_group in ('OL', 'SPEC')) "
        f"from read_parquet('{snaps}') "
        f"left join read_parquet('{players}') on pfr_id = pfr_player_id "
        "where game_type = 'REG' and week <= 15 and offense_snaps + defense_snaps > 0 "
        "group by pfr_player_id"
    ).fetchall()
    # Someone without an id could not be shown
    assert [pfr_id for pfr_id, player, _ in played if player is None] == []
    expected = [player for _, player, has_no_numbers in played if not has_no_numbers]
    assert len(expected) > 1500
    assert sorted(data["players"]) == sorted(expected)
    assert len({player["slug"] for player in data["players"].values()}) == len(expected)


# Known players who were nowhere on the site while it had only those on its lists. By id, because
# the source has two players called Lamar Jackson.
PASSERS_BELOW_THE_MINIMUM = {
    "00-0040668": "Shedeur Sanders",
    "00-0034796": "Lamar Jackson",
    "00-0036389": "Jalen Hurts",
}
DEFENDERS_ON_NO_LIST = {
    "00-0036932": "Micah Parsons",
    "00-0036874": "Pat Surtain II",
    "00-0034790": "Derwin James",
}


@pytest.fixture(scope="module")
def raw_plays() -> duckdb.DuckDBPyRelation:
    """The play-by-play of weeks 1 to 15 as it was downloaded, before any of our tables."""
    plays = (RAW_DIR / "play_by_play_2026.parquet").as_posix()
    return duckdb.sql(
        f"select * from read_parquet('{plays}') where season_type = 'REG' and week <= 15"
    )


@pytest.mark.parametrize("passer", PASSERS_BELOW_THE_MINIMUM)
def test_a_passer_below_the_minimum_has_the_right_totals(
    data: dict, raw_plays: duckdb.DuckDBPyRelation, passer: str
) -> None:
    player = data["players"][passer]
    assert player["name"] == PASSERS_BELOW_THE_MINIMUM[passer]
    totals = (
        raw_plays.filter(f"passer_player_id = '{passer}'")
        .filter("pass_attempt = 1 and two_point_attempt = 0")
        .aggregate(
            "count(*) filter (sack = 0), sum(complete_pass), sum(passing_yards), "
            "sum(pass_touchdown), sum(interception), sum(sack)"
        )
        .fetchall()[0]
    )
    line = player["stats"]["passing"]
    stats = ("attempts", "completions", "yards", "touchdowns", "interceptions", "sacks_taken")
    assert [line[stat]["value"] for stat in stats] == list(totals)
    assert line["qualified"] is False


@pytest.mark.parametrize("defender", DEFENDERS_ON_NO_LIST)
def test_a_defender_on_no_list_has_the_right_totals(
    data: dict, raw_plays: duckdb.DuckDBPyRelation, defender: str
) -> None:
    def times(*columns: str) -> int:
        named = " + ".join(f"count(*) filter ({name}_player_id = '{defender}')" for name in columns)
        return raw_plays.aggregate(named).fetchall()[0][0]

    player = data["players"][defender]
    assert player["name"] == DEFENDERS_ON_NO_LIST[defender]
    line = {stat: number["value"] for stat, number in player["stats"]["defense"].items() if number}
    assert line == {
        "sacks": times("sack") + times("half_sack_1", "half_sack_2") / 2,
        "interceptions": times("interception"),
        "tackles": times(
            *("solo_tackle_1", "solo_tackle_2", "tackle_with_assist_1", "tackle_with_assist_2"),
            *(f"assist_tackle_{number}" for number in (1, 2, 3, 4)),
        ),
        "tackles_for_loss": times("tackle_for_loss_1", "tackle_for_loss_2"),
        "qb_hits": times("qb_hit_1", "qb_hit_2"),
        "passes_defended": times("pass_defense_1", "pass_defense_2"),
        "forced_fumbles": times("forced_fumble_player_1", "forced_fumble_player_2"),
    }


def test_only_players_on_a_list_have_places(data: dict) -> None:
    on_a_list = {player for board in data["boards"] for player in board["players"]}
    on_a_list |= named(data["leaders"])
    for player, entry in data["players"].items():
        places = [
            number["rank"]
            for line in entry["stats"].values()
            for stat, number in line.items()
            if stat != "qualified"
        ]
        if player in on_a_list:
            assert any(places), entry["name"]
        else:
            assert not any(places), entry["name"]
            assert all(line["qualified"] is False for line in entry["stats"].values())


def test_those_in_no_box_score_change_nothing_for_the_others(
    data: dict,
    player_stats_2026: pd.DataFrame,
    player_games_2026: pd.DataFrame,
    results_2026: pd.DataFrame,
) -> None:
    """Dozens of zeros more, and every list and place in the league stays as it was."""
    in_box_score = player_games_2026.loc[player_games_2026["in_box_score"], "player_id"]
    fewer = player_stats_2026[player_stats_2026["player_id"].isin(in_box_score)]
    assert 20 < len(player_stats_2026) - len(fewer) < 200
    before = all_players(fewer, player_games_2026, results_2026, 2026, 15)
    for part in ("boards", "leaders", "week_best"):
        assert before[part] == data[part]
    assert before["players"].items() <= data["players"].items()


def test_someone_without_a_play_has_true_zeros_and_no_averages(by_name: dict) -> None:
    """Vannett has been on the field for over 100 plays, and nobody has thrown to him."""
    vannett = by_name["Nick Vannett"]
    assert sum(game["snap_share"] for game in vannett["weeks"]) > 100
    assert vannett["stats"] == {
        "receiving": {
            "qualified": False,
            **{
                stat: {"value": None if stat in ("yards_per_catch", "epa_per_target") else 0}
                | {"rank": None}
                for stat in BOARDS["receiving"].stats
            },
        }
    }
    assert not any("receiving" in game for game in vannett["weeks"])
    # A defender without a line in any box score
    tupou = by_name["Josh Tupou"]["stats"]
    assert list(tupou) == ["defense"]
    assert {tupou["defense"][stat]["value"] for stat in BOARDS["defense"].stats} == {0}


def test_a_player_always_has_the_board_of_their_position() -> None:
    run = {"qualified": False, "yards": {"value": 5, "rank": 300}}
    receiver = season_boards({"rushing": run}, "WR", on_a_list=False)
    assert list(receiver) == ["rushing", "receiving"]
    assert receiver["rushing"]["yards"] == {"value": 5, "rank": None}
    assert receiver["receiving"]["catches"] == {"value": 0, "rank": None}
    # A place stays for someone who is on another list
    assert season_boards({"rushing": run}, "RB", on_a_list=True) == {"rushing": run}
    # A position the source has never used before
    assert list(season_boards({}, "XX", on_a_list=False)) == ["receiving"]
    assert list(season_boards({"defense": run}, "XX", on_a_list=False)) == ["defense"]


def test_a_short_list_names_those_level_with_its_last_place(data: dict) -> None:
    def level(part: str, board: str, stat: str) -> list[str]:
        row = next(row for row in data[part] if (row["board"], row["stat"]) == (board, stat))
        return sorted(data["players"][player]["name"] for player in row["level"])

    # Prescott has as many touchdown passes as Cousins, who is fifth
    assert level("leaders", "passing", "touchdowns") == ["Dak Prescott"]
    assert level("leaders", "receiving", "touchdowns") == ["Isaiah Likely"]
    assert level("leaders", "passing", "yards") == []
    assert "Myles Garrett" in level("week_best", "defense", "sacks")
    places = pd.Series({"a": 1, "b": 2, "c": 2, "d": 2, "e": 5})
    assert first_few(list("abcde"), places, 2) == (["a", "b"], ["c", "d"])
    assert first_few(list("ab"), places, 5) == (["a", "b"], [])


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
