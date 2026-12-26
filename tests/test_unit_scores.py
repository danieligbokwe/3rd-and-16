"""Unit scores land on the right scale, adjust for opponents and match the approved prototype."""

import itertools

import pandas as pd
import pytest

from models.unit_scores.definitions import COMBINED, UNITS
from models.unit_scores.ratings import adjusted_ratings, plain_rate
from models.unit_scores.scores import unit_scores
from models.unit_scores.training import season_halves, season_to_prepare
from pipeline.config import ROOT
from pipeline.season import SeasonState
from pipeline.tables import load_team_games


@pytest.fixture(scope="module")
def games_2026() -> pd.DataFrame:
    games = load_team_games(2026)
    return games[games["week"] <= 15]


@pytest.fixture(scope="module")
def scores_2026(games_2026: pd.DataFrame) -> pd.DataFrame:
    return unit_scores(games_2026, 2026)


def test_scores_match_the_prototype(scores_2026: pd.DataFrame) -> None:
    known = pd.read_csv(ROOT / "prototypes" / "unit_scores_2026.csv", index_col="team")
    gap = (scores_2026[known.columns] - known).abs()
    # Half a point is rounding; the rest leaves room for later stat corrections
    assert gap.max().max() < 2


def test_every_team_is_scored_on_the_100_scale(scores_2026: pd.DataFrame) -> None:
    assert scores_2026.shape == (32, len(UNITS) + len(COMBINED))
    assert scores_2026.notna().all().all()
    assert scores_2026.mean().to_numpy() == pytest.approx(100)
    assert scores_2026.std().to_numpy() == pytest.approx(15)


def test_every_game_has_pressure_counts(games_2026: pd.DataFrame) -> None:
    assert games_2026[["pressures", "yards_before_contact"]].notna().all().all()
    assert not games_2026.duplicated(["game_id", "off"]).any()


def test_ratings_adjust_for_a_hard_schedule() -> None:
    """A and B allow the same pressure, but only A faces the fierce pass rush."""
    rows = [
        {"off": off, "def": rush, "home": week % 2, "dropbacks": 40, "pressures": pressures}
        for week in range(6)
        for off, rush, pressures in [("A", "FIERCE", 12), ("B", "SOFT", 12)]
    ]
    # Two shared opponents show how different the pass rushes are
    for off, (rush, pressures) in itertools.product("CD", [("FIERCE", 16), ("SOFT", 4)]):
        rows += [{"off": off, "def": rush, "home": 0, "dropbacks": 40, "pressures": pressures}] * 3
    games = pd.DataFrame(rows)

    plain = plain_rate(games, "off", "pressure")
    assert plain["A"] == plain["B"]
    adjusted = adjusted_ratings(games, "pressure")["off"]
    assert adjusted["A"] < adjusted["B"]


def test_summer_training_prepares_the_next_season() -> None:
    assert season_to_prepare(SeasonState(2026, 15, "in_season")) == 2026
    assert season_to_prepare(SeasonState(2026, 22, "offseason")) == 2027


def test_scoring_waits_for_late_pressure_counts(games_2026: pd.DataFrame) -> None:
    late = games_2026.assign(pressures=games_2026["pressures"].where(games_2026["week"] < 15))
    with pytest.raises(ValueError, match="No pressure counts yet"):
        unit_scores(late, 2026)


def test_later_weeks_never_reach_the_inputs(games_2026: pd.DataFrame) -> None:
    changed = games_2026.copy()
    changed.loc[changed["week"] > 9, ["pressures", "sacks", "epa_sum"]] *= 3
    before, after = season_halves(games_2026), season_halves(changed)
    inputs = [c for c in before.columns if not c.startswith("late_")]
    pd.testing.assert_frame_equal(before[inputs], after[inputs])
