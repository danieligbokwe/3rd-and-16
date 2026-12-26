"""The rankings match the known answers and describe every team."""

import pandas as pd
import pytest

from pipeline.config import TEAMS
from pipeline.rankings import places_moved, rank, rankings, round_for_site, weekly_scores

# Best team and score for each unit, 2026 through week 15
LEADERS = {
    "offensive_line": ("LA", 135),
    "pass_rush": ("MIN", 146),
    "defensive_front": ("SEA", 133),
    "secondary": ("TB", 124),
    "defense": ("MIN", 130),
}


@pytest.fixture(scope="module")
def week_15(games_2026: pd.DataFrame, weekly_2026) -> dict:
    return rankings(games_2026, weekly_2026)


def test_leaders_match_the_known_answers(week_15: dict) -> None:
    assert [unit["key"] for unit in week_15["units"]] == list(LEADERS)
    for unit in week_15["units"]:
        team, score = LEADERS[unit["key"]]
        assert unit["teams"][0]["team"] == team
        # Later stat corrections can move a score slightly
        assert unit["teams"][0]["score"] == pytest.approx(score, abs=2)


def test_scores_and_parts_belong_to_the_right_team(week_15: dict, weekly_2026) -> None:
    for unit in week_15["units"]:
        for row in unit["teams"]:
            for name, score in {unit["key"]: row["score"], **row["parts"]}.items():
                assert score == round(weekly_2026.now.loc[row["team"], name])


def test_games_nobody_charted_are_named_where_they_matter(week_15: dict) -> None:
    """All five were in week 12. The secondary's numbers come from play-by-play alone (D-018)."""
    five = [("CHI", "DET"), ("DEN", "PIT"), ("GB", "LA"), ("KC", "BUF"), ("PHI", "DAL")]
    for unit in week_15["units"]:
        named = [(game["week"], game["away"], game["home"]) for game in unit["games_left_out"]]
        expected = [] if unit["key"] == "secondary" else [(12, *teams) for teams in five]
        assert named == expected


def test_every_team_has_its_own_rank(week_15: dict) -> None:
    for unit in week_15["units"]:
        rows = unit["teams"]
        assert [row["rank"] for row in rows] == list(range(1, 33))
        assert {row["team"] for row in rows} == TEAMS
        scores = [row["score"] for row in rows]
        assert scores == sorted(scores, reverse=True)


def test_each_row_has_the_columns_its_unit_promises(week_15: dict) -> None:
    columns = {unit["key"]: (unit["parts"], unit["stats"]) for unit in week_15["units"]}
    assert columns == {
        "offensive_line": (
            ["pass_block", "run_block"],
            ["pressure_rate_allowed", "run_success_rate"],
        ),
        "pass_rush": ([], ["pressure_rate", "sack_rate"]),
        "defensive_front": (
            ["pass_rush", "run_front"],
            ["pressure_rate", "run_success_rate_allowed"],
        ),
        "secondary": ([], ["clean_epa_allowed", "explosive_pass_rate_allowed"]),
        "defense": ([], ["epa_per_play_allowed"]),
    }
    for unit in week_15["units"]:
        for row in unit["teams"]:
            assert (list(row["parts"]), list(row["stats"])) == (unit["parts"], unit["stats"])


def test_trend_runs_from_week_5_to_the_current_score(week_15: dict) -> None:
    assert (week_15["season"], week_15["through_week"], week_15["trend_from_week"]) == (2026, 15, 5)
    for unit in week_15["units"]:
        for row in unit["teams"]:
            assert len(row["trend"]) == 11
            assert row["trend"][-1] == row["score"]


def test_plain_stats_come_from_the_right_side(week_15: dict, games_2026: pd.DataFrame) -> None:
    def shown(unit: str, team: str) -> dict[str, float]:
        rows = next(entry["teams"] for entry in week_15["units"] if entry["key"] == unit)
        return next(row["stats"] for row in rows if row["team"] == team)

    def charted_dropbacks(side: str, team: str) -> float:
        rows = games_2026[(games_2026[side] == team) & games_2026["pressures"].notna()]
        return rows["dropbacks"].sum()

    # The Rams' own passes and runs, then what the Vikings' opponents did against them
    rams = games_2026[games_2026["off"] == "LA"].sum(numeric_only=True)
    assert shown("offensive_line", "LA") == {
        "pressure_rate_allowed": round(100 * rams["pressures"] / charted_dropbacks("off", "LA"), 1),
        "run_success_rate": round(100 * rams["rush_success"] / rams["carries"], 1),
    }
    against = games_2026[games_2026["def"] == "MIN"].sum(numeric_only=True)
    assert shown("pass_rush", "MIN") == {
        "pressure_rate": round(100 * against["pressures"] / against["dropbacks"], 1),
        "sack_rate": round(100 * against["sacks"] / against["dropbacks"], 1),
    }
    assert shown("defense", "MIN") == {
        "epa_per_play_allowed": round(against["epa_sum"] / against["plays"], 2)
    }
    assert shown("defensive_front", "MIN") == {
        "pressure_rate": round(100 * against["pressures"] / against["dropbacks"], 1),
        "run_success_rate_allowed": round(100 * against["rush_success"] / against["carries"], 1),
    }
    assert shown("secondary", "MIN") == {
        "clean_epa_allowed": round(against["clean_epa"] / against["clean_dropbacks"], 2),
        "explosive_pass_rate_allowed": round(
            100 * against["explosive"] / against["clean_dropbacks"], 1
        ),
    }


def test_movement_counts_places_gained() -> None:
    before = pd.Series({"A": 120.0, "B": 110.0, "C": 100.0})
    now = pd.Series({"C": 125.0, "A": 115.0, "B": 105.0})
    assert places_moved(before, now).to_dict() == {"A": -1, "B": -1, "C": 2}


def test_scores_that_round_equal_keep_their_order() -> None:
    assert rank(pd.Series({"A": 109.6, "B": 110.4, "C": 110.1})).to_dict() == {
        "B": 1,
        "C": 2,
        "A": 3,
    }


def test_no_number_shows_as_minus_zero() -> None:
    assert str(round_for_site(-0.0004, 3)) == "0.0"


@pytest.mark.parametrize(
    ("value", "decimals", "shown"),
    [(28.25, 1, 28.3), (5.446, 1, 5.4), (0.285, 2, 0.29), (-0.045, 2, -0.05), (0.1 + 0.2, 1, 0.3)],
)
def test_a_five_rounds_up_and_nothing_else_does(value: float, decimals: int, shown: float) -> None:
    assert round_for_site(value, decimals) == shown


@pytest.mark.parametrize("week", [1, 2, 5])
def test_early_weeks(games_2026: pd.DataFrame, week: int) -> None:
    games = games_2026[games_2026["week"] <= week]
    data = rankings(games, weekly_scores(games, 2026))
    assert (data["through_week"], data["trend_from_week"]) == (week, week)
    for unit in data["units"]:
        assert all(row["trend"] == [row["score"]] for row in unit["teams"])
        moved = [row["moved"] for row in unit["teams"]]
        if week == 1:
            # Nothing to compare with yet, which is not the same as staying in place
            assert moved == [None] * 32
        else:
            assert sum(moved) == 0 and any(moved)


def test_a_team_with_no_earlier_score_has_not_moved(games_2026: pd.DataFrame) -> None:
    """A game moved out of week 1 leaves two teams with nothing to compare with in week 2."""
    late_start = (games_2026["week"] == 1) & games_2026["game_id"].str.contains("KC")
    games = games_2026[(games_2026["week"] <= 2) & ~late_start]
    data = rankings(games, weekly_scores(games, 2026))
    absent = set(games_2026.loc[late_start, "off"])
    assert len(absent) == 2
    for unit in data["units"]:
        assert {row["team"] for row in unit["teams"] if row["moved"] is None} == absent
