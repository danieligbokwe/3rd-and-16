"""The site's two data files change together, and a failed run changes neither."""

import json
from pathlib import Path

import pandas as pd
import pytest

from pipeline import site_data
from pipeline.season import SeasonState
from pipeline.site_data import write_json_files
from tests.conftest import DAY_AFTER_WEEK_15

FILES = ("rankings.json", "teams.json")
LAST_GOOD = "last good version"
WEEK_15 = SeasonState(2026, 15, "in_season")


def test_one_bad_file_stops_both(tmp_path: Path) -> None:
    good, bad = tmp_path / "good.json", tmp_path / "bad.json"
    write_json_files({good: {"score": 100}, bad: {"score": 90}})
    with pytest.raises(ValueError):
        write_json_files({good: {"score": 101}, bad: {"score": float("nan")}})
    assert json.loads(good.read_text(encoding="utf-8")) == {"score": 100}
    assert json.loads(bad.read_text(encoding="utf-8")) == {"score": 90}
    assert sorted(tmp_path.iterdir()) == [bad, good]


@pytest.fixture
def run_main(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    schedule: pd.DataFrame,
    games_2026: pd.DataFrame,
    teams: pd.DataFrame,
):
    """Run main() on 2026 data that is already here, writing to a temporary folder."""
    for name in FILES:
        (tmp_path / name).write_text(LAST_GOOD, encoding="utf-8")

    def run(
        state: SeasonState = WEEK_15,
        games: pd.DataFrame = games_2026,
        season_schedule: pd.DataFrame = schedule,
        problems: tuple[str, ...] = (),
    ) -> None:
        monkeypatch.setattr(site_data, "WEB_DATA_DIR", tmp_path)
        monkeypatch.setattr(site_data, "today_eastern", lambda: DAY_AFTER_WEEK_15)
        monkeypatch.setattr(site_data, "load_schedule", lambda: season_schedule)
        monkeypatch.setattr(site_data, "season_state", lambda *_: state)
        monkeypatch.setattr(site_data, "load_team_games", lambda _: games)
        monkeypatch.setattr(site_data, "find_problems", lambda *_: list(problems))
        monkeypatch.setattr(site_data, "load_teams", lambda: teams)
        site_data.main()

    return run, tmp_path


def test_both_files_describe_the_same_week(run_main) -> None:
    run, folder = run_main
    run()
    rankings, teams = (json.loads((folder / name).read_text(encoding="utf-8")) for name in FILES)
    assert (rankings["season"], rankings["through_week"]) == (2026, 15)
    assert (teams["season"], teams["through_week"]) == (2026, 15)
    assert sorted(path.name for path in folder.iterdir()) == sorted(FILES)


def test_a_half_finished_week_changes_nothing(run_main, games_2026: pd.DataFrame) -> None:
    run, folder = run_main
    run()
    before = {name: (folder / name).read_text(encoding="utf-8") for name in FILES}
    # A few week 15 games, played again in week 16 while the rest of that week is still to come
    started = games_2026[games_2026["week"] == 15].head(6).assign(week=16)
    started["game_id"] = started["game_id"].str.replace("2026_15_", "2026_16_")
    run(games=pd.concat([games_2026, started]))
    assert {name: (folder / name).read_text(encoding="utf-8") for name in FILES} == before


def test_offseason_label_stops_at_the_regular_season(run_main) -> None:
    run, folder = run_main
    # The last complete week counts the playoffs, but the games given end at week 15
    run(SeasonState(2026, 22, "offseason"))
    for name in FILES:
        assert json.loads((folder / name).read_text(encoding="utf-8"))["through_week"] == 15


def test_failed_runs_keep_the_last_good_files(
    run_main, games_2026: pd.DataFrame, schedule: pd.DataFrame
) -> None:
    run, folder = run_main
    late = games_2026.assign(pressures=games_2026["pressures"].where(games_2026["week"] < 15))
    failures = [
        (SystemExit, "Week 1 of 2026", {"state": SeasonState(2026, 0, "in_season")}),
        (SystemExit, "Duplicate plays", {"problems": ("Duplicate plays: 1",)}),
        (
            SystemExit,
            "completion_rate is 0.000",
            {"games": games_2026.assign(completions=0)},
        ),
        (ValueError, "No pressure counts yet", {"games": late}),
        (ValueError, r"No score for \['LA'\]", {"games": games_2026[games_2026["off"] != "LA"]}),
        (
            ValueError,
            r"different games for \['KC', 'NE'\]",
            {"season_schedule": schedule[schedule["game_id"] != "2026_15_NE_KC"]},
        ),
    ]
    for error, message, arguments in failures:
        with pytest.raises(error, match=message):
            run(**arguments)
        for name in FILES:
            assert (folder / name).read_text(encoding="utf-8") == LAST_GOOD
