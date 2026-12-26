"""The season engine picks the right season and week without a year in the code."""

import pandas as pd
import pytest

from pipeline.season import SeasonState, season_state


@pytest.mark.parametrize(
    ("day", "expected"),
    [
        ("2025-09-03", SeasonState(2024, 22, "offseason")),
        ("2025-09-05", SeasonState(2025, 0, "in_season")),
        ("2025-09-10", SeasonState(2025, 1, "in_season")),
        ("2026-02-20", SeasonState(2025, 22, "offseason")),
        ("2026-09-20", SeasonState(2026, 1, "in_season")),
        ("2026-12-26", SeasonState(2026, 15, "in_season")),
    ],
)
def test_replays_past_days(schedule: pd.DataFrame, day: str, expected: SeasonState) -> None:
    assert season_state(schedule, day) == expected


def small_schedule() -> pd.DataFrame:
    """Two weeks of two games. One week 1 game has no score."""
    return pd.DataFrame(
        {
            "game_id": ["a", "b", "c", "d"],
            "season": 2030,
            "week": [1, 1, 2, 2],
            "game_type": "REG",
            "gameday": ["2030-09-08", "2030-09-08", "2030-09-15", "2030-09-15"],
            "home_score": [20, None, 17, 24],
        }
    )


def test_an_unplayed_game_holds_the_week_open() -> None:
    assert season_state(small_schedule(), "2030-09-20").last_complete_week == 0


def test_a_cancelled_game_does_not_hold_the_week_open() -> None:
    state = season_state(small_schedule(), "2030-09-20", cancelled=frozenset({"b"}))
    assert state.last_complete_week == 2


def test_todays_games_do_not_count_yet() -> None:
    state = season_state(small_schedule(), "2030-09-15", cancelled=frozenset({"b"}))
    assert state.last_complete_week == 1


def test_no_finished_games_is_an_error() -> None:
    with pytest.raises(ValueError, match="no finished games"):
        season_state(small_schedule(), "2030-09-01")
