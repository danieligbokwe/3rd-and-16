"""Unit scores land on the right scale, adjust for opponents and match the approved prototype."""

import itertools
from pathlib import Path

import duckdb
import pandas as pd
import pytest

from models.unit_scores.definitions import CHARTED, COMBINED, MEASURES, UNITS
from models.unit_scores.ratings import adjusted_ratings, plain_rate
from models.unit_scores.scores import unit_scores
from models.unit_scores.training import season_halves, season_to_prepare
from pipeline.config import RAW_DIR, ROOT
from pipeline.season import SeasonState
from pipeline.tables import connect, plays_path, run_sql

# Pro Football Reference has zeros for everything people record in these games
UNCHARTED_2026 = {
    "2026_12_CHI_DET",
    "2026_12_DEN_PIT",
    "2026_12_GB_LA",
    "2026_12_KC_BUF",
    "2026_12_PHI_DAL",
}


@pytest.fixture(scope="module")
def scores_2026(games_2026: pd.DataFrame) -> pd.DataFrame:
    return unit_scores(games_2026, 2026)


def test_method_matches_the_prototype(games_2026: pd.DataFrame) -> None:
    """The prototype counted uncharted games as zero, so this puts the source's zeros back."""
    con = duckdb.connect()
    passing, rushing = (RAW_DIR / f"advstats_week_{kind}_2026.parquet" for kind in ("pass", "rush"))
    source = con.sql(
        "select game_id, passing.team as off, pressures, hits, yards_before_contact "
        "from (select game_id, team, sum(times_pressured) as pressures, sum(times_hit) as hits "
        f"from '{passing.as_posix()}' group by all) passing "
        "join (select game_id, team, sum(rushing_yards_before_contact) as yards_before_contact "
        f"from '{rushing.as_posix()}' group by all) rushing using (game_id, team)"
    ).df()
    game = ["game_id", "off"]
    as_before = games_2026.set_index(game).fillna(source.set_index(game)).reset_index()
    scores = unit_scores(as_before, 2026)
    known = pd.read_csv(ROOT / "prototypes" / "unit_scores_2026.csv", index_col="team")
    # Half a point is rounding; the rest leaves room for later stat corrections
    assert (scores[known.columns] - known).abs().max().max() < 2


def test_leaving_out_uncharted_games_is_fair_to_the_bears(scores_2026: pd.DataFrame) -> None:
    """With zeros for week 12 in Detroit, their defense came out at 92, 24th (D-018)."""
    assert scores_2026.loc["CHI", "defense"] == pytest.approx(100, abs=2)


def test_every_team_is_scored_on_the_100_scale(scores_2026: pd.DataFrame) -> None:
    assert scores_2026.shape == (32, len(UNITS) + len(COMBINED))
    assert scores_2026.notna().all().all()
    assert scores_2026.mean().to_numpy() == pytest.approx(100)
    assert scores_2026.std().to_numpy() == pytest.approx(15)


def test_only_uncharted_games_go_without_counts(games_2026: pd.DataFrame) -> None:
    for column in ("pressures", "hits", "yards_before_contact"):
        # They may still be charted one day
        assert set(games_2026.loc[games_2026[column].isna(), "game_id"]) <= UNCHARTED_2026
    assert not games_2026.duplicated(["game_id", "off"]).any()


def test_a_game_with_only_zeros_is_blank_and_no_other_changes(
    games_2026: pd.DataFrame, tmp_path: Path
) -> None:
    game = "2026_15_NE_KC"
    recorded = {
        "pass": "times_blitzed times_hurried times_hit passing_drops passing_bad_throws",
        "rush": "rushing_yards_after_contact",
    }
    paths = {}
    for kind, columns in recorded.items():
        source = (RAW_DIR / f"advstats_week_{kind}_2026.parquet").as_posix()
        paths[f"{kind}_path"] = (tmp_path / f"{kind}.parquet").as_posix()
        zeros = ", ".join(f"if(game_id = '{game}', 0, {c}) as {c}" for c in columns.split())
        duckdb.execute(
            f"copy (select * replace ({zeros}) from '{source}') to '{paths[f'{kind}_path']}'"
        )
    with connect(plays_path(2026)) as con:
        changed = run_sql(con, "team_games", **paths)
    changed = changed[changed["week"] <= 15].reset_index(drop=True)

    blank = changed["game_id"] == game
    counts = ["pressures", "hits", "yards_before_contact"]
    assert blank.sum() == 2 and changed.loc[blank, counts].isna().all().all()
    assert (changed.loc[blank, ["pass_charted", "rush_charted"]] == 0).all().all()
    pd.testing.assert_frame_equal(changed[~blank], games_2026.reset_index(drop=True)[~blank])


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


@pytest.mark.parametrize("measure", CHARTED)
def test_scoring_waits_for_late_counts(games_2026: pd.DataFrame, measure: str) -> None:
    """Blank and not marked as uncharted means the count is still on its way."""
    late = games_2026.copy()
    late.loc[late["game_id"] == "2026_15_NE_KC", MEASURES[measure][0]] = None
    with pytest.raises(ValueError, match=r"No pressure counts yet for \['2026_15_NE_KC'\]"):
        unit_scores(late, 2026)
    not_there = late.astype({CHARTED[measure]: "Int64"})
    not_there.loc[not_there["game_id"] == "2026_15_NE_KC", CHARTED[measure]] = pd.NA
    with pytest.raises(ValueError, match="No pressure counts yet"):
        unit_scores(not_there, 2026)


def test_later_weeks_never_reach_the_inputs(games_2026: pd.DataFrame) -> None:
    changed = games_2026.copy()
    changed.loc[changed["week"] > 9, ["pressures", "sacks", "epa_sum"]] *= 3
    before, after = season_halves(games_2026), season_halves(changed)
    inputs = [c for c in before.columns if not c.startswith("late_")]
    pd.testing.assert_frame_equal(before[inputs], after[inputs])
