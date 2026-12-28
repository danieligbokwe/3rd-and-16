"""The Games tab lists every game with the right time, score, favorite and mismatch (D-015)."""

import duckdb
import pandas as pd
import pytest

from pipeline.config import TEAMS
from pipeline.games import all_games, favorite, mismatch
from pipeline.rankings import WeeklyScores
from pipeline.tables import run_sql
from tests.conftest import DAY_AFTER_WEEK_15


def season_games(schedule: pd.DataFrame, season: int, today: str) -> pd.DataFrame:
    """Every game of a season as it was known on a given day."""
    with duckdb.connect() as con:
        con.register("schedule", schedule)
        con.register("team_results", run_sql(con, "team_results", season=season, today=today))
        return run_sql(con, "games", season=season)


def on_the_site(
    schedule: pd.DataFrame, scores: WeeklyScores, today: str, season: int = 2026, week: int = 16
) -> dict[str, dict]:
    """The games in games.json by id, on a given day."""
    games = all_games(season_games(schedule, season, today), scores, week, today)["games"]
    return {game["id"]: game for game in games}


@pytest.fixture(scope="module")
def data(schedule: pd.DataFrame, weekly_2026: WeeklyScores) -> dict:
    games = season_games(schedule, 2026, DAY_AFTER_WEEK_15)
    return all_games(games, weekly_2026, 16, DAY_AFTER_WEEK_15)


def test_every_game_is_there_with_the_fields_the_site_reads(data: dict) -> None:
    """Renaming a field breaks pages, so this changes only together with the site."""
    assert list(data) == ["season", "through_week", "scores_before", "games"]
    assert (data["season"], data["through_week"]) == (2026, 15)
    assert data["scores_before"] == DAY_AFTER_WEEK_15
    assert len(data["games"]) == 272
    for game in data["games"]:
        assert " ".join(game) == (
            "id week round date kickoff away home neutral stadium away_points home_points "
            "overtime favorite mismatch"
        )
        assert {game["away"], game["home"]} <= TEAMS
        assert (game["home_points"] is None) == (game["week"] > 15)
        assert (game["mismatch"] is None) == (game["week"] != 16)
        assert game["favorite"] is None or game["week"] > 15


def test_games_are_in_the_order_they_kick_off(data: dict) -> None:
    # A game without a time goes after the rest of its day
    order = [(game["date"], game["kickoff"] or "later") for game in data["games"]]
    assert order == sorted(order)


def test_kickoffs_are_eastern_in_summer_and_winter_time(data: dict) -> None:
    games = {game["id"]: game for game in data["games"]}
    assert games["2026_01_NE_SEA"]["kickoff"] == "2026-09-09T20:20:00-04:00"
    assert games["2026_16_CIN_IND"]["kickoff"] == "2026-12-26T16:30:00-05:00"


def test_a_score_waits_until_the_day_after(
    schedule: pd.DataFrame, weekly_2026: WeeklyScores
) -> None:
    friday = on_the_site(schedule, weekly_2026, "2026-12-25")
    thursday_game = friday["2026_16_HOU_PHI"]
    assert (thursday_game["away_points"], thursday_game["home_points"]) == (17, 13)
    assert thursday_game["favorite"] is None and thursday_game["mismatch"] is None
    # The Christmas games have scores in the schedule by now, but were played that Friday
    assert friday["2026_16_GB_CHI"]["home_points"] is None
    assert friday["2026_16_GB_CHI"]["mismatch"] is not None


def test_ties_overtime_and_neutral_fields(data: dict) -> None:
    games = {game["id"]: game for game in data["games"]}
    tie = games["2026_15_BAL_PIT"]
    assert (tie["away_points"], tie["home_points"], tie["overtime"]) == (13, 13, True)
    assert games["2026_01_SF_LA"]["neutral"] is True
    assert games["2026_01_NE_SEA"]["neutral"] is games["2026_01_NE_SEA"]["overtime"] is False


def test_the_last_week_has_no_times_until_the_league_sets_them(
    schedule: pd.DataFrame, weekly_2026: WeeklyScores
) -> None:
    """Until then the schedule gives all 16 games the same time."""
    unset = schedule.copy()
    last = (unset["season"] == 2026) & (unset["week"] == 18)
    unset.loc[last, ["gameday", "gametime"]] = ["2027-01-10", "13:00"]
    # Two games move to Saturday, but nobody has set a time yet
    unset.loc[last & unset["home_team"].isin(["CAR", "LA"]), "gameday"] = "2027-01-09"
    games = on_the_site(unset, weekly_2026, DAY_AFTER_WEEK_15)
    assert [game["kickoff"] for game in games.values() if game["week"] == 18] == [None] * 16
    assert games["2026_18_SEA_LA"]["date"] == "2027-01-09"

    unset.loc[unset["game_id"] == "2026_18_SEA_LA", "gametime"] = "16:25"
    games = on_the_site(unset, weekly_2026, DAY_AFTER_WEEK_15)
    assert games["2026_18_SEA_LA"]["kickoff"] == "2027-01-09T16:25:00-05:00"
    assert games["2026_18_ATL_CAR"]["kickoff"] == "2027-01-09T13:00:00-05:00"


def test_missing_facts_are_blank(schedule: pd.DataFrame, weekly_2026: WeeklyScores) -> None:
    bare = schedule.copy()
    bare.loc[bare["game_id"] == "2026_17_NO_ATL", ["gametime", "spread_line", "stadium"]] = None
    games = on_the_site(bare, weekly_2026, DAY_AFTER_WEEK_15)
    game = games["2026_17_NO_ATL"]
    assert game["kickoff"] is game["favorite"] is game["stadium"] is None
    # Its place is after that Sunday's other games
    order = list(games)
    assert (
        order.index("2026_17_DEN_NE")
        < order.index("2026_17_NO_ATL")
        < order.index("2026_17_HOU_GB")
    )


@pytest.mark.parametrize(
    ("line", "expected"),
    [
        (3.5, {"team": "HOME", "points": 3.5}),
        (-7.0, {"team": "AWAY", "points": 7.0}),
        (0.0, {"team": None, "points": 0.0}),
        (float("nan"), None),
    ],
)
def test_the_line_names_the_favorite(line: float, expected: dict | None) -> None:
    assert favorite("HOME", "AWAY", line) == expected


def test_mismatch_is_the_widest_gap_between_facing_units() -> None:
    units = pd.DataFrame(
        {
            "pass_rush": [120.4, 80.0, 100.0],
            "pass_block": [100.0, 95.4, 130.0],
            "run_front": [100.0, 118.4, 90.0],
            "run_block": [92.6, 120.0, 70.0],
        },
        index=["HOME", "AWAY", "OTHER"],
    )
    scores = WeeklyScores(2030, 3, 3, {3: units})
    # AWAY's run front is 25.8 points better than HOME's run blocking, and HOME's pass rush 25.0
    # better than AWAY's pass blocking. From rounded scores the two would be level at 25.
    assert mismatch("HOME", "AWAY", scores) == {
        "strong": {"team": "AWAY", "unit": "run_front", "rank": 1},
        "weak": {"team": "HOME", "unit": "run_block", "rank": 2},
    }
    # The better side can also be the offense
    assert mismatch("OTHER", "AWAY", scores)["strong"] == {
        "team": "OTHER",
        "unit": "pass_block",
        "rank": 1,
    }


def test_a_cancelled_game_is_left_out(schedule: pd.DataFrame, weekly_2026: WeeklyScores) -> None:
    games = season_games(schedule, 2026, DAY_AFTER_WEEK_15)
    data = all_games(games, weekly_2026, 16, DAY_AFTER_WEEK_15, frozenset({"2026_16_HOU_PHI"}))
    assert len(data["games"]) == 271


def test_playoff_games_are_listed_with_their_round(
    schedule: pd.DataFrame, weekly_2026: WeeklyScores
) -> None:
    """The Monday of the 2025 wild card round, with one game left to play."""
    games = on_the_site(schedule, weekly_2026, "2026-01-12", season=2025, week=19)
    rounds = pd.Series([game["round"] for game in games.values()]).value_counts()
    assert rounds.to_dict() == {"REG": 272, "WC": 6, "DIV": 4, "CON": 2, "SB": 1}
    assert [game["id"] for game in games.values() if game["mismatch"]] == ["2025_19_HOU_PIT"]


def test_a_playoff_game_waits_for_both_teams(
    schedule: pd.DataFrame, weekly_2026: WeeklyScores
) -> None:
    game = schedule[schedule["game_id"] == "2026_17_NO_ATL"]
    known = game.assign(game_id="2026_19_NO_ATL", week=19, game_type="WC", gameday="2027-01-16")
    half_known = known.assign(game_id="2026_19_ATL", away_team=None)
    games = on_the_site(pd.concat([schedule, known, half_known]), weekly_2026, DAY_AFTER_WEEK_15)
    assert games["2026_19_NO_ATL"]["round"] == "WC"
    assert len(games) == 273


def test_in_summer_every_game_is_final(schedule: pd.DataFrame, weekly_2026: WeeklyScores) -> None:
    games = on_the_site(schedule, weekly_2026, "2026-06-01", season=2025, week=23).values()
    assert all(game["home_points"] is not None and game["kickoff"] for game in games)
    assert not any(game["mismatch"] or game["favorite"] for game in games)
