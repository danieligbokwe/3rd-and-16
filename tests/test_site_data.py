"""The site's data file has the right numbers, and a failed run never replaces it."""

import json
from pathlib import Path

import pandas as pd
import pytest

from pipeline import site_data
from pipeline.config import ROOT, TEAMS
from pipeline.season import SeasonState
from pipeline.site_data import offensive_line, places_moved, rank, write_json


@pytest.fixture(scope="module")
def teams() -> pd.DataFrame:
    """Stand-in names and colors, so these tests need no extra download."""
    codes = sorted(TEAMS)
    return pd.DataFrame({"team_name": codes, "team_nick": codes, "team_color": "#000000"}, codes)


@pytest.fixture(scope="module")
def week_15(games_2026: pd.DataFrame, teams: pd.DataFrame) -> dict:
    return offensive_line(games_2026, 2026, teams)


def test_ranking_matches_the_prototype(week_15: dict) -> None:
    known = pd.read_csv(ROOT / "prototypes" / "unit_scores_2026.csv", index_col="team")
    assert [row["team"] for row in week_15["teams"][:3]] == ["LA", "ATL", "BUF"]
    assert list(known.loc[["LA", "ATL", "BUF"], "offensive_line"]) == [135, 129, 123]
    for row in week_15["teams"]:
        for score, column in [
            ("score", "offensive_line"),
            ("pass_block", "pass_block"),
            ("run_block", "run_block"),
        ]:
            # Later stat corrections can move a score slightly
            assert row[score] == pytest.approx(known.loc[row["team"], column], abs=2)


def test_every_team_has_its_own_rank(week_15: dict) -> None:
    rows = week_15["teams"]
    assert [row["rank"] for row in rows] == list(range(1, 33))
    assert {row["team"] for row in rows} == TEAMS
    scores = [row["score"] for row in rows]
    assert scores == sorted(scores, reverse=True)


def test_trend_runs_from_week_5_to_the_current_score(week_15: dict) -> None:
    assert (week_15["season"], week_15["through_week"], week_15["trend_from_week"]) == (2026, 15, 5)
    for row in week_15["teams"]:
        assert len(row["trend"]) == 11
        assert row["trend"][-1] == row["score"]


def test_plain_stats_are_percentages(week_15: dict, games_2026: pd.DataFrame) -> None:
    rams = games_2026[games_2026["off"] == "LA"]
    row = week_15["teams"][0]
    pressure = 100 * rams["pressures"].sum() / rams["dropbacks"].sum()
    run_success = 100 * rams["rush_success"].sum() / rams["carries"].sum()
    assert row["pressure_rate"] == round(pressure, 1)
    assert row["run_success_rate"] == round(run_success, 1)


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


@pytest.mark.parametrize("week", [1, 2, 5])
def test_early_weeks(games_2026: pd.DataFrame, teams: pd.DataFrame, week: int) -> None:
    data = offensive_line(games_2026[games_2026["week"] <= week], 2026, teams)
    assert (data["through_week"], data["trend_from_week"]) == (week, week)
    assert all(row["trend"] == [row["score"]] for row in data["teams"])
    # Nothing to compare with after week 1; from week 2 on, teams do move
    assert any(row["moved"] for row in data["teams"]) == (week > 1)


def test_missing_numbers_never_replace_the_file(tmp_path: Path) -> None:
    out = tmp_path / "scores.json"
    write_json({"score": 100}, out)
    with pytest.raises(ValueError):
        write_json({"score": float("nan")}, out)
    assert json.loads(out.read_text(encoding="utf-8")) == {"score": 100}
    assert list(tmp_path.iterdir()) == [out]


@pytest.fixture
def run_main(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    schedule: pd.DataFrame,
    games_2026: pd.DataFrame,
    teams: pd.DataFrame,
):
    """Run main() on 2026 data that is already here, writing to a temporary folder."""
    teams_csv = tmp_path / "teams.csv"
    teams.rename_axis("team_abbr").to_csv(teams_csv)
    out = tmp_path / "web" / "offensive_line.json"
    out.parent.mkdir()
    out.write_text("last good version", encoding="utf-8")

    def run(
        state: SeasonState, games: pd.DataFrame = games_2026, problems: tuple[str, ...] = ()
    ) -> None:
        monkeypatch.setattr(site_data, "WEB_DATA_DIR", out.parent)
        monkeypatch.setattr(site_data, "load_schedule", lambda: schedule)
        monkeypatch.setattr(site_data, "season_state", lambda *_: state)
        monkeypatch.setattr(site_data, "load_team_games", lambda _: games)
        monkeypatch.setattr(site_data, "find_problems", lambda *_: list(problems))
        monkeypatch.setattr(site_data, "download", lambda *_: teams_csv)
        site_data.main()

    return run, out


def test_offseason_label_stops_at_the_regular_season(run_main) -> None:
    run, out = run_main
    # The last complete week counts the playoffs, but the games given end at week 15
    run(SeasonState(2026, 22, "offseason"))
    assert json.loads(out.read_text(encoding="utf-8"))["through_week"] == 15


def test_failed_runs_keep_the_last_good_file(run_main, games_2026: pd.DataFrame) -> None:
    run, out = run_main
    week_15 = SeasonState(2026, 15, "in_season")
    late = games_2026.assign(pressures=games_2026["pressures"].where(games_2026["week"] < 15))
    failures = [
        (SystemExit, "Week 1 of 2026", {"state": SeasonState(2026, 0, "in_season")}),
        (SystemExit, "Duplicate plays", {"state": week_15, "problems": ("Duplicate plays: 1",)}),
        (ValueError, "No pressure counts yet", {"state": week_15, "games": late}),
        (
            ValueError,
            r"No score for \['LA'\]",
            {"state": week_15, "games": games_2026[games_2026["off"] != "LA"]},
        ),
    ]
    for error, message, arguments in failures:
        with pytest.raises(error, match=message):
            run(**arguments)
        assert out.read_text(encoding="utf-8") == "last good version"
