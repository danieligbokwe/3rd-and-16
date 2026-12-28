"""Each team page has the right record, stats and games (D-012)."""

import duckdb
import pandas as pd
import pytest

from pipeline import team_pages as team_pages_module
from pipeline.rankings import WeeklyScores, rankings
from pipeline.tables import run_sql
from pipeline.team_pages import next_game, ranked_stats, team_pages

STAT_ORDER = [
    "points_per_game",
    "yards_per_play",
    "epa_per_play",
    "epa_per_pass",
    "epa_per_run",
    "success_rate",
    "third_down_rate",
    "turnovers_per_game",
]


@pytest.fixture(scope="module")
def pages(
    teams: pd.DataFrame,
    stats_2026: pd.DataFrame,
    results_2026: pd.DataFrame,
    weekly_2026: WeeklyScores,
) -> dict:
    return team_pages(teams, stats_2026, results_2026, weekly_2026)


@pytest.fixture(scope="module")
def by_team(pages: dict) -> dict[str, dict]:
    return {page["team"]: page for page in pages["teams"]}


def test_there_is_one_page_per_team_in_name_order(pages: dict) -> None:
    assert (pages["season"], pages["through_week"]) == (2026, 15)
    names = [page["name"] for page in pages["teams"]]
    assert len(set(names)) == 32
    assert names == sorted(names)
    assert len({page["slug"] for page in pages["teams"]}) == 32


def test_pages_have_the_fields_the_site_reads(pages: dict) -> None:
    """Renaming a field breaks pages, so this list changes only together with the site."""
    for page in pages["teams"]:
        assert list(page) == [
            "team",
            "slug",
            "name",
            "nickname",
            "conference",
            "division",
            "colors",
            "record",
            "division_rank",
            "scores",
            "stats",
            "games",
            "uncounted_games",
            "next_game",
        ]
        assert [(stat["group"], stat["key"]) for stat in page["stats"]] == [
            (group, key) for group in ("offense", "defense") for key in STAT_ORDER
        ]
        assert set(page["scores"]) == {
            "offensive_line",
            "pass_rush",
            "defensive_front",
            "secondary",
            "defense",
            "pass_block",
            "run_block",
            "run_front",
        }


def test_records_match_the_standings_and_add_up(pages: dict, by_team: dict) -> None:
    assert by_team["KC"]["record"] == {"wins": 9, "losses": 5, "ties": 0}
    assert by_team["BAL"]["record"] == {"wins": 4, "losses": 9, "ties": 1}
    totals = pd.DataFrame([page["record"] for page in pages["teams"]]).sum()
    assert totals["wins"] == totals["losses"]
    assert totals["ties"] % 2 == 0
    for page in pages["teams"]:
        assert sum(page["record"].values()) == len(page["games"])


def test_games_read_the_same_from_both_sides(by_team: dict) -> None:
    mirrored = {"W": "L", "L": "W", "T": "T"}
    for team, page in by_team.items():
        weeks = [game["week"] for game in page["games"]]
        assert weeks == sorted(set(weeks)) and weeks[-1] <= 15
        for game in page["games"]:
            other_games = by_team[game["opponent"]]["games"]
            assert {
                "week": game["week"],
                "opponent": team,
                "home": not game["home"],
                "points": game["opponent_points"],
                "opponent_points": game["points"],
                "result": mirrored[game["result"]],
            } in other_games


def test_byes_are_left_out_and_ties_are_shown(by_team: dict) -> None:
    ravens = by_team["BAL"]["games"]
    assert 13 not in [game["week"] for game in ravens]
    assert ravens[-1] == {
        "week": 15,
        "opponent": "PIT",
        "home": False,
        "points": 13,
        "opponent_points": 13,
        "result": "T",
    }


def test_scores_agree_with_the_rankings(
    by_team: dict, games_2026: pd.DataFrame, weekly_2026: WeeklyScores
) -> None:
    for unit in rankings(games_2026, weekly_2026)["units"]:
        for row in unit["teams"]:
            shown = by_team[row["team"]]["scores"][unit["key"]]
            assert shown == {"score": row["score"], "rank": row["rank"]}
    # The defense ranking and the team page show the same plain stat
    allowed = {
        row["team"]: row["stats"]["epa_per_play_allowed"]
        for row in rankings(games_2026, weekly_2026)["units"][-1]["teams"]
    }
    for team, page in by_team.items():
        stat = next(
            s for s in page["stats"] if (s["group"], s["key"]) == ("defense", "epa_per_play")
        )
        assert stat["value"] == allowed[team]


def test_every_rank_in_scores_is_used_once(pages: dict) -> None:
    for unit in pages["teams"][0]["scores"]:
        ranks = sorted(page["scores"][unit]["rank"] for page in pages["teams"])
        assert ranks == list(range(1, 33))


@pytest.mark.parametrize(
    ("side", "stat", "best_is_highest"),
    [
        ("offense", "points_per_game", True),
        ("offense", "epa_per_run", True),
        ("offense", "turnovers_per_game", False),
        ("defense", "points_per_game", False),
        ("defense", "third_down_rate", False),
        ("defense", "turnovers_per_game", True),
    ],
)
def test_first_place_is_always_the_best(
    stats_2026: pd.DataFrame, side: str, stat: str, best_is_highest: bool
) -> None:
    values = stats_2026[stats_2026["side"] == side].set_index("team")[stat]
    best = values.max() if best_is_highest else values.min()
    for team, lines in ranked_stats(stats_2026).items():
        rank = next(x["rank"] for x in lines if (x["group"], x["key"]) == (side, stat))
        assert (rank == 1) == (values[team] == pytest.approx(best, abs=1e-9))


def test_equal_teams_share_a_place(stats_2026: pd.DataFrame) -> None:
    # The same number reached two ways, as when 0.1 + 0.2 is not quite 0.3
    tied = stats_2026.copy()
    offense = tied.index[tied["side"] == "offense"]
    tied.loc[offense, "points_per_game"] = 20.0
    tied.loc[offense[:3], "points_per_game"] = [0.1 + 0.2, 0.3, 40.0]
    ranks = {
        team: lines[0]["rank"]
        for team, lines in ranked_stats(tied).items()
        if team in set(tied.loc[offense[:4], "team"])
    }
    assert list(ranks.values()) == [31, 31, 1, 2]


def test_next_game_is_the_first_one_not_finished(
    by_team: dict, con_2026: duckdb.DuckDBPyConnection, schedule: pd.DataFrame
) -> None:
    assert {page["next_game"]["week"] for page in by_team.values()} == {16}
    assert by_team["CIN"]["next_game"] == {
        "week": 16,
        "date": "2026-12-26",
        "opponent": "IND",
        "home": False,
    }
    assert by_team["IND"]["next_game"]["home"]
    # Houston and Philadelphia played week 16 on a Thursday, so on Friday they look to week 17
    con_2026.register("schedule", schedule)
    friday = run_sql(con_2026, "team_results", season=2026, today="2026-12-25")
    left = friday[friday["result"].isna()]
    assert next_game(left[left["team"] == "HOU"])["week"] == 17
    assert next_game(left[left["team"] == "KC"])["week"] == 16
    assert next_game(left[left["team"] == "nobody"]) is None


def test_a_game_in_an_unfinished_week_is_shown_but_not_counted(
    by_team: dict,
    con_2026: duckdb.DuckDBPyConnection,
    schedule: pd.DataFrame,
    teams: pd.DataFrame,
    stats_2026: pd.DataFrame,
    weekly_2026: WeeklyScores,
) -> None:
    """On the Friday of week 16, only Houston at Philadelphia had been played."""
    con_2026.register("schedule", schedule)
    friday = run_sql(con_2026, "team_results", season=2026, today="2026-12-25")
    on_friday = {
        page["team"]: page for page in team_pages(teams, stats_2026, friday, weekly_2026)["teams"]
    }
    assert on_friday["HOU"]["uncounted_games"] == [
        {
            "week": 16,
            "opponent": "PHI",
            "home": False,
            "points": 17,
            "opponent_points": 13,
            "result": "W",
        }
    ]
    assert {team for team, page in on_friday.items() if page["uncounted_games"]} == {"HOU", "PHI"}
    for team, page in on_friday.items():
        assert page["record"] == by_team[team]["record"]
        assert page["games"] == by_team[team]["games"]


def test_a_cancelled_game_is_never_next(
    monkeypatch: pytest.MonkeyPatch,
    teams: pd.DataFrame,
    stats_2026: pd.DataFrame,
    results_2026: pd.DataFrame,
    weekly_2026: WeeklyScores,
) -> None:
    monkeypatch.setattr(team_pages_module, "CANCELLED_GAMES", frozenset({"2026_16_HOU_PHI"}))
    pages = team_pages(teams, stats_2026, results_2026, weekly_2026)
    weeks = {page["team"]: page["next_game"]["week"] for page in pages["teams"]}
    assert {team for team, week in weeks.items() if week != 16} == {"HOU", "PHI"}


def test_stats_and_record_must_cover_the_same_games(
    teams: pd.DataFrame,
    stats_2026: pd.DataFrame,
    results_2026: pd.DataFrame,
    weekly_2026: WeeklyScores,
) -> None:
    missing = results_2026.assign(
        result=results_2026["result"].mask(results_2026["game_id"] == "2026_15_NE_KC")
    )
    with pytest.raises(ValueError, match=r"different games for \['KC', 'NE'\]"):
        team_pages(teams, stats_2026, missing, weekly_2026)
