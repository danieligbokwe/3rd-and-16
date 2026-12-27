"""Player pages compare players fairly, and careers match official totals (D-014, D-026)."""

import duckdb
import pandas as pd
import pytest

from pipeline.player_pages import (
    GROUPS,
    PLACES,
    SPLITS,
    career,
    career_in_short,
    compare,
    percentiles,
    shares_beaten,
)
from pipeline.players import BOARDS
from pipeline.tables import PageTables, run_sql

# Official career totals after the 2024 season
CAREERS_THROUGH_2024 = [
    ("Travis Kelce", "receiving", {"catches": 1004, "yards": 12151, "touchdowns": 77}, 175),
    ("Derrick Henry", "rushing", {"yards": 11423, "touchdowns": 106}, 136),
    ("T.J. Watt", "defense", {"sacks": 108}, 121),
    ("Matthew Stafford", "passing", {"touchdowns": 377, "interceptions": 188}, 222),
    ("Aaron Rodgers", "passing", {"touchdowns": 503, "interceptions": 116}, 248),
]


@pytest.fixture(scope="module")
def page(players_2026: dict, pages_2026: dict):
    """Find a player's page by name, if nobody else has that name."""

    def find(name: str) -> dict:
        [player] = [key for key, one in players_2026["players"].items() if one["name"] == name]
        return pages_2026["players"][player]

    return find


def split(page: dict, board: str, key: str) -> dict:
    """One row of a player's splits."""
    return next(row for row in page["splits"][board] if row["key"] == key)


def test_fields_are_those_the_site_reads(players_2026: dict, pages_2026: dict) -> None:
    """Renaming a field breaks pages, so this changes only together with the site."""
    assert list(pages_2026) == ["season", "through_week", "groups", "league", "players"]
    assert (pages_2026["season"], pages_2026["through_week"]) == (2026, 15)
    assert list(pages_2026["groups"]) == ["QB", "RB", "WR", "TE", "EDGE", "DL", "LB", "CB", "S"]
    assert pages_2026["groups"]["QB"]["minimum"] == {"stat": "attempts", "per_team_game": 14}
    assert pages_2026["groups"]["S"]["minimum"] == {"stat": "snap_share", "at_least": 50}
    league_fields = {
        "passing": "depth side share epa completion_rate",
        "receiving": "depth side share epa completion_rate",
        "rushing": "lane share yards_per_carry epa",
    }
    for board, fields in league_fields.items():
        rows = pages_2026["league"][board]
        assert len(rows) == (7 if board == "rushing" else 12)
        assert all(" ".join(row) == fields for row in rows)
        assert sum(row["share"] for row in rows) == pytest.approx(100, abs=0.5)

    throw = "depth side plays share completions yards touchdowns interceptions epa"
    run = "lane plays share yards touchdowns yards_per_carry epa"
    assert players_2026["players"].keys() == pages_2026["players"].keys()
    for player, page in pages_2026["players"].items():
        assert " ".join(page) == (
            "born draft first_season compare not_compared zones splits penalties career"
        )
        season = players_2026["players"][player]["stats"]
        # Without a play there is nothing to put on a field or to split
        plays = {"passing": "attempts", "rushing": "carries", "receiving": "targets"}
        on = [board for board in plays if board in season and season[board][plays[board]]["value"]]
        assert sorted(page["zones"]) == sorted(page["splits"]) == sorted(on)
        for board, rows in page["zones"].items():
            assert [" ".join(row) for row in rows] == (
                [run] * 7 if board == "rushing" else [throw] * 12
            )
            # The places are always there, in the same order
            keys = PLACES[board][0]
            assert [{key: row[key] for key in keys} for row in rows] == PLACES[board]
            for row in rows:
                assert (row["epa"] is None) == (row["plays"] == 0)
        for rows in page["splits"].values():
            order = [SPLITS.index(row["key"]) for row in rows]
            assert order == sorted(set(order))
        assert list(page["penalties"]) == ["count", "yards", "types"]
        assert list(page["career"]) == ["seasons", "total"]
        seasons = [season["season"] for season in page["career"]["seasons"]]
        assert seasons == sorted(set(seasons), reverse=True) and seasons[0] == 2026


def test_percentiles_are_the_share_of_others_beaten() -> None:
    # Of the four others, 5 beats none, both 7s beat one and draw one, and 9 beats three
    assert percentiles(pd.Series([5, 7, 7, 9, 12])).tolist() == [0, 37.5, 37.5, 75, 100]
    fewer_is_better = percentiles(pd.Series([5, 7, 7, 9, 12]), more_is_better=False)
    assert fewer_is_better.tolist() == [100, 62.5, 62.5, 25, 0]
    # Level apart from float noise
    assert percentiles(pd.Series([0.1 + 0.2, 0.3, 0.4])).tolist() == [25, 25, 100]


def test_a_level_number_is_not_beaten(page) -> None:
    assert shares_beaten(pd.Series([5, 7, 7, 9, 12])).tolist() == [0, 25, 25, 75, 100]
    # 13 other edge rushers forced two fumbles as well. The percentile counts half of them as beaten
    fumbles = next(
        row for row in page("Alex Highsmith")["compare"]["stats"] if row["stat"] == "forced_fumbles"
    )
    level = 100 - fumbles["beats"] - fumbles["trails"]
    assert level > 15
    assert fumbles["percentile"] == pytest.approx(fumbles["beats"] + level / 2, abs=1)


def test_players_are_compared_with_their_position(page, pages_2026: dict) -> None:
    burrow = page("Joe Burrow")["compare"]
    assert burrow["group"] == "QB"
    assert [stat["stat"] for stat in burrow["stats"]] == list(GROUPS["QB"].stats)
    # Someone is best and someone is worst at everything, also where less is better
    for group in GROUPS:
        for number, stat in enumerate(GROUPS[group].stats):
            places = [
                page["compare"]["stats"][number]
                for page in pages_2026["players"].values()
                if page["compare"] and page["compare"]["group"] == group
            ]
            assert {place["stat"] for place in places} == {stat}
            assert all(0 <= place["percentile"] <= 100 for place in places)
    sack_rates = {
        place["value"]: place["percentile"]
        for page in pages_2026["players"].values()
        if page["compare"] and page["compare"]["group"] == "QB"
        for place in page["compare"]["stats"]
        if place["stat"] == "sack_rate"
    }
    assert sack_rates[min(sack_rates)] == 100 and sack_rates[max(sack_rates)] == 0


def test_a_two_way_player_is_compared_with_defenders(page) -> None:
    hunter = page("Travis Hunter")["compare"]
    assert hunter["group"] == "CB"
    interceptions = next(s for s in hunter["stats"] if s["stat"] == "interceptions")
    assert interceptions["value"] == 5 and interceptions["percentile"] > 95


def test_nobody_is_compared_below_the_minimum(page) -> None:
    # Garrett missed half the season, and Kamara has catches but too few carries
    assert page("Myles Garrett")["compare"] is None
    assert page("Alvin Kamara")["compare"] is None


def test_everyone_is_compared_or_told_why_not(page, players_2026: dict, pages_2026: dict) -> None:
    """Missing shows as blank with a reason."""
    pages = pages_2026["players"]
    assert not any(player["compare"] and player["not_compared"] for player in pages.values())
    reasons = [player["not_compared"] for player in pages.values() if player["not_compared"]]
    assert all(reason["has"] < reason["needs"] for reason in reasons)
    # The rest are defenders in a role that none of our groups covers. The source has one on
    # kickoffs for Siran Neal, and calls Nick Emmanwori an outside linebacker
    rest = [key for key, one in pages.items() if not one["compare"] and not one["not_compared"]]
    assert len(rest) < 0.1 * len(pages)
    assert all("defense" in players_2026["players"][key]["stats"] for key in rest)
    for name in ("Siran Neal", "Nick Emmanwori"):
        assert page(name) in [pages[key] for key in rest]
    # Sanders has thrown too little to be ranked or compared
    assert page("Shedeur Sanders")["not_compared"] == {
        "group": "QB",
        "stat": "attempts",
        "has": 114,
        "needs": 196,
    }
    # Pittsburgh has played 14 games, and 6.25 carries for each is 87.5
    assert page("Rico Dowdle")["not_compared"] == {
        "group": "RB",
        "stat": "carries",
        "has": 87,
        "needs": 88,
    }
    garrett = page("Myles Garrett")["not_compared"]
    assert (garrett["group"], garrett["stat"], garrett["needs"]) == ("EDGE", "snap_share", 50)


def test_the_reason_uses_the_players_own_team_and_never_rounds_up() -> None:
    """One team has played a game less, so its players need fewer carries."""
    comparison = pd.DataFrame(
        {
            "comparison_group": ["RB", "RB", "RB", "LB", "LB"],
            "snap_share": [None, None, None, 49.99, None],
        },
        index=["bye", "no bye", "no carry", "linebacker", "no count"],
    )
    for group in GROUPS.values():
        comparison[[stat for stat in group.stats if stat not in comparison]] = 0.0
    stats = pd.DataFrame(
        {"team_games": [13, 14, 14, 14, 14], "rushing_carries": [81, 81, None, None, None]},
        index=comparison.index,
    ).reindex(columns=["team_games", "rushing_carries", "passing_attempts", "receiving_catches"])
    groups, places, short = compare(stats, comparison)
    assert not places and all(group["size"] == 0 for group in groups.values())
    assert {player: (row["has"], row["needs"]) for player, row in short.items()} == {
        "bye": (81, 82),
        "no bye": (81, 88),
        "no carry": (0, 88),
        "linebacker": (49.9, 50),
        # Missing stays missing
        "no count": (None, 50),
    }


def test_shares_and_rates_are_worked_out_from_the_games_played() -> None:
    """A team with 40 targets and 60 snaps a game, and players who missed one of its two games."""
    names = "player_id team game_id week receiving_targets defense_snaps rushing_runs_of_10"
    games = [
        ("receiver", "KC", "one", 1, 10, None, None),
        ("other", "KC", "one", 1, 30, None, None),
        ("other", "KC", "two", 2, 40, None, None),
        ("runner", "KC", "two", 2, None, None, 3),
        ("safety", "KC", "one", 1, None, 60, None),
        ("ten others", "KC", "one", 1, None, 600, None),
        ("ten others", "KC", "two", 2, None, 615, None),
        # Was in for all 90 snaps in Las Vegas, then for 45 of Kansas City's 60
        ("traded", "LV", "three", 1, None, 90, None),
        ("traded", "KC", "two", 2, None, 45, None),
        ("ten more", "LV", "three", 1, None, 900, None),
        ("ten more", "LV", "four", 2, None, 880, None),
    ]
    stats = {
        "receiver": ("WR", 1, {"receiving_targets": 10, "receiving_catches": 5}),
        "runner": ("RB", 1, {"rushing_carries": 12, "rushing_yards": 60}),
        "safety": ("SS", 1, {"defense_tackles": 4}),
        "traded": ("SS", 2, {"defense_tackles": 9}),
    }
    columns = [f"{board}_{stat}" for board in BOARDS for stat in BOARDS[board].stats]
    with duckdb.connect() as con:
        con.register("player_games", pd.DataFrame(games, columns=names.split()))
        con.register(
            "player_stats",
            pd.DataFrame(
                [
                    {"player_id": key, "team": "KC", "position": position, "games": played}
                    | dict.fromkeys(columns)
                    | values
                    for key, (position, played, values) in stats.items()
                ]
            ).astype(dict.fromkeys(columns, float)),
        )
        safeties = pd.DataFrame({"gsis_id": ["safety", "traded"], "ngs_position": "SAFETY"})
        con.register("players", safeties)
        table = run_sql(con, "player_comparison").set_index("player_id")
    groups = {"receiver": "WR", "runner": "RB", "safety": "S", "traded": "S"}
    assert table["comparison_group"].to_dict() == groups
    # Ten of the team's 40 targets that day, not of its 80 this season
    assert table.loc["receiver", "target_share"] == 25
    assert table.loc["receiver", "catch_rate"] == 50
    # But half of the season's 120 snaps, since playing time is what the minimum is about
    assert table.loc["safety", "snap_share"] == 50
    # 135 of the 150 snaps of the team at the time. Of Kansas City's 120 it would be 112.5
    assert table.loc["traded", "snap_share"] == 90
    assert table.loc["runner", "ten_yard_run_rate"] == 25
    # Nobody has thrown to him, which is a true zero
    assert table.loc["runner", "receiving_yards_per_game"] == 0


def test_zones_hold_every_throw_but_spikes(page, players_2026: dict, con_2026) -> None:
    burrow = page("Joe Burrow")["zones"]["passing"]
    attempts = players_2026["players"]["00-0036442"]["stats"]["passing"]["attempts"]["value"]
    spikes = con_2026.sql(
        "select count(*) from plays where qb_spike = 1 and week <= 15 "
        "and passer_player_id = '00-0036442'"
    ).fetchall()[0][0]
    assert sum(zone["plays"] for zone in burrow) == attempts - spikes
    assert sum(zone["touchdowns"] for zone in burrow) == 32


def test_lateraled_yards_go_to_whoever_gained_them(page) -> None:
    """Evans caught a third-down pass and gave the ball to Samuel, who ran 80 yards to score."""
    before, after = page("Mike Evans"), page("Deebo Samuel Sr.")
    assert split(before, "receiving", "third_fourth_down")["touchdowns"] == 1
    assert split(after, "receiving", "third_fourth_down") == {
        "key": "third_fourth_down",
        "targets": 8,
        "catches": 6,
        "yards": 154,
        "touchdowns": 2,
        "epa_per_target": 0.38,
    }
    # It was not thrown to Samuel, so it is in none of his zones
    assert sum(zone["touchdowns"] for zone in after["zones"]["receiving"]) == 3


def test_yards_after_a_lateral_are_not_after_a_catch(page, players_2026: dict) -> None:
    """Those 80 yards made Samuel first in yards after each catch, with 10.8."""
    samuel, shakir = (
        next(row for row in page(name)["compare"]["stats"] if row["stat"] == "yac_per_catch")
        for name in ("Deebo Samuel Sr.", "Khalil Shakir")
    )
    assert (shakir["value"], shakir["percentile"]) == (9.5, 100)
    assert (samuel["value"], samuel["percentile"]) == (8.7, 99)
    season = next(
        player["stats"]["receiving"]
        for player in players_2026["players"].values()
        if player["name"] == "Deebo Samuel Sr."
    )
    assert season["yards_after_catch"]["value"] == 330
    assert season["catches_of_20"]["value"] == 5


def test_kneel_downs_are_carries_without_expected_points(page, players_2026: dict) -> None:
    """Half of Young's carries are kneel-downs, and with them the average run seemed to hurt."""
    rushing = {
        player["name"]: player["stats"]["rushing"]
        for player in players_2026["players"].values()
        if player["position"] == "QB" and "rushing" in player["stats"]
    }
    right = {"Bryce Young": 0.7, "Joe Burrow": 0.21, "Aaron Rodgers": 0.34, "Josh Allen": 0.42}
    assert {name: rushing[name]["epa_per_carry"]["value"] for name in right} == right
    assert rushing["Bryce Young"]["carries"]["value"] == 18
    assert rushing["Josh Allen"]["epa_per_carry"]["rank"] == 1

    young = split(page("Bryce Young"), "rushing", "second_half")
    assert (young["carries"], young["runs"], young["epa_per_carry"]) == (14, 6, 0.42)
    allen = page("Josh Allen")
    assert split(allen, "rushing", "ahead")["epa_per_carry"] == 0.32
    assert split(allen, "rushing", "red_zone")["epa_per_carry"] == 0.23


def test_penalties_add_up(page, pages_2026: dict) -> None:
    assert page("Ja'Marr Chase")["penalties"] == {
        "count": 2,
        "yards": 10,
        "types": [{"type": "False Start", "count": 2, "yards": 10}],
    }
    for player in pages_2026["players"].values():
        types = player["penalties"]["types"]
        assert player["penalties"]["count"] == sum(row["count"] for row in types)
        assert [row["count"] for row in types] == sorted(
            (row["count"] for row in types), reverse=True
        )


@pytest.mark.parametrize(("name", "board", "totals", "games"), CAREERS_THROUGH_2024)
def test_careers_match_official_totals(
    page, name: str, board: str, totals: dict, games: int
) -> None:
    seasons = [season for season in page(name)["career"]["seasons"] if season["season"] <= 2024]
    assert sum(season["games"] for season in seasons) == games
    for stat, total in totals.items():
        assert sum(season[board][stat] for season in seasons if board in season) == total


def test_past_yards_can_be_a_little_off(page) -> None:
    """The source counts some 2011 plays twice and misses others, which nothing here can repair."""
    for name, official in [("Aaron Rodgers", 62952), ("Matthew Stafford", 59809)]:
        seasons = page(name)["career"]["seasons"]
        yards = sum(s["passing"]["yards"] for s in seasons if s["season"] <= 2024)
        assert yards == pytest.approx(official, rel=0.001)


def test_careers_have_every_official_number(page) -> None:
    allen = page("Josh Allen")["career"]
    by_season = {season["season"]: season for season in allen["seasons"]}
    # He threw a pass, got the ball back on a lateral and scored
    assert by_season[2024]["receiving"] == {"targets": 0, "catches": 0, "yards": 7, "touchdowns": 1}
    assert allen["total"]["receiving"]["touchdowns"] == 2
    # One season with a single game, on special teams
    kelce = page("Travis Kelce")["career"]["seasons"][-1]
    assert kelce == {"season": 2013, "team": "KC", "games": 1}
    # One pass knocked down in 2017 does not make him a defender
    assert "defense" not in page("Travis Kelce")["career"]["total"]
    assert list(page("Travis Hunter")["career"]["total"]) == [
        "seasons",
        "games",
        "rushing",
        "receiving",
        "defense",
    ]


def test_teams_that_moved_have_their_present_code(page) -> None:
    mack = {season["season"]: season["team"] for season in page("Khalil Mack")["career"]["seasons"]}
    assert (mack[2014], mack[2017], mack[2018], mack[2022]) == ("LV", "LV", "CHI", "LAC")


def test_what_was_not_recorded_is_blank(page_tables_2026: PageTables) -> None:
    """The source has zeros for tackles for loss before 2012, and nobody had zero."""
    seasons = page_tables_2026.seasons
    miller = seasons[seasons["player_id"] == "00-0027940"].set_index("season")
    assert miller.loc[2011, "defense_sacks"] == 11.5
    assert pd.isna(miller.loc[2011, "defense_tackles_for_loss"])
    assert miller.loc[2012, "defense_tackles_for_loss"] > 20


def test_a_total_with_an_unknown_part_is_unknown() -> None:
    row = {f"{board}_{stat}": None for board in BOARDS for stat in BOARDS[board].stats}
    row |= {f"defense_{stat}": 2 for stat in BOARDS["defense"].stats} | {"team": "DEN", "games": 16}
    data = career(
        [
            row | {"season": 2012, "defense_sacks": 18.5},
            row | {"season": 2011, "defense_sacks": 11.5, "defense_tackles_for_loss": None},
        ]
    )
    assert data["total"]["seasons"] == 2 and data["total"]["games"] == 32
    assert data["total"]["defense"]["sacks"] == 30.0
    assert data["total"]["defense"]["tackles_for_loss"] is None
    assert list(data["seasons"][0]) == ["season", "team", "games", "defense"]


def test_a_career_in_three_numbers() -> None:
    """The search puts Lamar Jackson ahead of the other Jacksons by these."""
    both_ways = {
        "seasons": 2,
        "games": 24,
        "rushing": {"carries": 3, "yards": -4, "touchdowns": 0},
        "receiving": {"targets": 60, "catches": 40, "yards": 504, "touchdowns": 3},
        "defense": {"tackles": 50, "sacks": 1.5, "interceptions": 2},
    }
    assert career_in_short(both_ways) == {
        "games": 24,
        "yards": 500,
        "sacks_and_interceptions": 3.5,
    }
    # Someone who has only blocked so far has no board. An unknown number does not stop the site
    blocker = {"seasons": 1, "games": 3}
    unknown = blocker | {"defense": {"tackles": 1, "sacks": None, "interceptions": 1}}
    assert career_in_short(blocker) == {"games": 3, "yards": 0, "sacks_and_interceptions": 0}
    assert career_in_short(unknown)["sacks_and_interceptions"] == 1
