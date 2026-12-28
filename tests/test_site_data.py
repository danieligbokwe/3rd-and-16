"""The site's data files change together, and a failed run changes none of them."""

import json
from pathlib import Path

import duckdb
import pandas as pd
import pytest

from pipeline import site_data
from pipeline.download import PastFiles, PlayerFiles, download_past_seasons
from pipeline.season import SeasonState
from pipeline.site_data import write_json_files
from pipeline.tables import connect
from tests.conftest import DAY_AFTER_WEEK_15

FILES = ("rankings.json", "teams.json", "players.json", "player_pages.json", "games.json")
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


def keep(files: PlayerFiles, folder: Path, condition: str) -> PlayerFiles:
    """Copies of the box scores and snap counts with only some of their games."""
    copies = {name: folder / f"{name}.parquet" for name in ("stats", "snaps")}
    for name, copy in copies.items():
        original = getattr(files, name).as_posix()
        duckdb.sql(
            f"copy (select * from read_parquet('{original}') where {condition}) "
            f"to '{copy.as_posix()}'"
        )
    return files._replace(**copies)


@pytest.fixture(scope="module")
def files_week_15(
    player_files_2026: PlayerFiles, tmp_path_factory: pytest.TempPathFactory
) -> PlayerFiles:
    """The player files as they were the day after week 15."""
    return keep(player_files_2026, tmp_path_factory.mktemp("week_15"), "week <= 15")


@pytest.fixture(scope="module")
def past_files() -> PastFiles:
    """Player totals of every season before 2026."""
    return download_past_seasons(2026)


@pytest.fixture
def run_main(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    schedule: pd.DataFrame,
    games_2026: pd.DataFrame,
    teams: pd.DataFrame,
    files_week_15: PlayerFiles,
    past_files: PastFiles,
):
    """Run main() as on the day after week 15 of 2026, writing to a temporary folder."""
    for name in FILES:
        (tmp_path / name).write_text(LAST_GOOD, encoding="utf-8")

    def plays_through_week_15(path: Path) -> duckdb.DuckDBPyConnection:
        con = connect(path)
        con.read_parquet(path.as_posix()).filter("week <= 15").create_view("plays")
        return con

    def run(
        state: SeasonState = WEEK_15,
        games: pd.DataFrame = games_2026,
        season_schedule: pd.DataFrame = schedule,
        problems: tuple[str, ...] = (),
        player_files: PlayerFiles = files_week_15,
        past: PastFiles = past_files,
    ) -> None:
        monkeypatch.setattr(site_data, "WEB_DATA_DIR", tmp_path)
        monkeypatch.setattr(site_data, "today_eastern", lambda: DAY_AFTER_WEEK_15)
        monkeypatch.setattr(site_data, "load_schedule", lambda: season_schedule)
        monkeypatch.setattr(site_data, "season_state", lambda *_: state)
        monkeypatch.setattr(site_data, "load_team_games", lambda _: games)
        monkeypatch.setattr(site_data, "connect", plays_through_week_15)
        monkeypatch.setattr(site_data, "download_player_files", lambda _: player_files)
        monkeypatch.setattr(site_data, "download_past_seasons", lambda _: past)
        monkeypatch.setattr(site_data, "find_problems", lambda *_: list(problems))
        monkeypatch.setattr(site_data, "load_teams", lambda: teams)
        site_data.main()

    return run, tmp_path


def test_all_files_describe_the_same_week(run_main) -> None:
    run, folder = run_main
    run()
    files = {name: json.loads((folder / name).read_text(encoding="utf-8")) for name in FILES}
    for data in files.values():
        assert (data["season"], data["through_week"]) == (2026, 15)
    assert files["games.json"]["scores_before"] == DAY_AFTER_WEEK_15
    players = files["players.json"]["players"]
    own_files = [f"player_pages/{player}.json" for player in players]
    written = [path.relative_to(folder).as_posix() for path in folder.rglob("*.json")]
    assert sorted(written) == sorted([*FILES, *own_files])
    # Each player's own file covers the same week and has what only their page shows
    pages = {
        player: json.loads((folder / name).read_text(encoding="utf-8"))
        for player, name in zip(players, own_files, strict=True)
    }
    for player, page in pages.items():
        assert (page["season"], page["through_week"]) == (2026, 15)
        assert len(page["weeks"]) == players[player]["games"]
        assert "weeks" not in players[player]
    assert "players" not in files["player_pages.json"]
    # Two whole careers in three numbers, for the search: Shedeur Sanders and Micah Parsons
    assert players["00-0040668"]["career"] == {
        "games": 15,
        "yards": 2351 + 317,
        "sacks_and_interceptions": 0,
    }
    assert players["00-0036932"]["career"] == {
        "games": 81,
        "yards": 0,
        "sacks_and_interceptions": 68,
    }
    # Every team a page needs to know is in teams.json
    known = {team["team"] for team in files["teams.json"]["teams"]}
    assert {player["team"] for player in players.values()} <= known
    careers = [page["career"]["seasons"] for page in pages.values()]
    assert {season["team"] for seasons in careers for season in seasons} <= known
    assert {page["draft"]["team"] for page in pages.values() if page["draft"]} <= known
    assert {game["home"] for game in files["games.json"]["games"]} <= known


def test_a_half_finished_week_changes_nothing(run_main, games_2026: pd.DataFrame) -> None:
    run, folder = run_main
    # Someone who has not played this season, from the last run of the season before
    last_year = folder / "player_pages" / "00-0000001.json"
    last_year.parent.mkdir()
    last_year.write_text(LAST_GOOD, encoding="utf-8")
    run()
    assert not last_year.exists()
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
        data = json.loads((folder / name).read_text(encoding="utf-8"))
        assert data["through_week"] == 15
    # The best games of the week are from the last week with games, not from the Super Bowl's
    players = json.loads((folder / "players.json").read_text(encoding="utf-8"))
    assert all(len(row["players"]) == 3 for row in players["week_best"])


def test_failed_runs_keep_the_last_good_files(
    run_main,
    tmp_path_factory: pytest.TempPathFactory,
    games_2026: pd.DataFrame,
    schedule: pd.DataFrame,
    files_week_15: PlayerFiles,
    past_files: PastFiles,
) -> None:
    run, folder = run_main
    late = games_2026.assign(pressures=games_2026["pressures"].where(games_2026["week"] < 15))
    day_behind = keep(files_week_15, tmp_path_factory.mktemp("late"), "game_id <> '2026_15_NE_KC'")
    failures = [
        (SystemExit, "Week 1 of 2026", {"state": SeasonState(2026, 0, "in_season")}),
        (SystemExit, "Duplicate plays", {"problems": ("Duplicate plays: 1",)}),
        (
            SystemExit,
            "completion_rate is 0.000",
            {"games": games_2026.assign(completions=0)},
        ),
        (
            SystemExit,
            r"no player stats for one or both teams: \['2026_15_NE_KC'\]",
            {"player_files": files_week_15._replace(stats=day_behind.stats)},
        ),
        (
            SystemExit,
            r"no snap counts for one or both teams: \['2026_15_NE_KC'\]",
            {"player_files": files_week_15._replace(snaps=day_behind.snaps)},
        ),
        (
            SystemExit,
            r"Seasons without numbers in any career: \[2025\]",
            {"past": past_files._replace(stats=past_files.stats[:-1])},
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
