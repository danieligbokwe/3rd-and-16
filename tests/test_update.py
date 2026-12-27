"""One command updates the site, or says why not and leaves everything as it was (D-004)."""

import json
import subprocess
from pathlib import Path
from urllib.error import URLError

import pytest

from pipeline import site_data, update

BURROW, COUSINS = "00-0036442", "00-0029604"


def files(
    week: int, passer: str, pages: tuple[str, ...], scores: dict[str, tuple[int, int] | None]
) -> dict[str, dict]:
    """A small copy of the site's data: one leader, one ranking, a few games and player pages."""
    names = {BURROW: "Joe Burrow", COUSINS: "Kirk Cousins"}
    return {
        "players.json": {
            "season": 2030,
            "through_week": week,
            "leaders": [
                {"board": "passing", "stat": "yards", "players": [{"id": passer, "rank": 1}]}
            ],
            "players": {player: {"name": name} for player, name in names.items()},
        },
        **{f"player_pages/{player}.json": {"through_week": week} for player in pages},
        "rankings.json": {"units": [{"key": "pass_rush", "teams": [{"team": "MIN"}]}]},
        "games.json": {
            "games": [
                {
                    "id": game,
                    "away": game.split("_")[0],
                    "home": game.split("_")[1],
                    "away_points": score and score[0],
                    "home_points": score and score[1],
                }
                for game, score in scores.items()
            ]
        },
    }


OLD = files(15, COUSINS, (COUSINS,), {"HOU_PHI": (17, 13), "CIN_IND": None})
# Burrow is new to the site, so there is one file more
NEW = files(16, BURROW, (BURROW, COUSINS), {"HOU_PHI": (17, 13), "CIN_IND": (41, 23)})


@pytest.fixture
def site(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    """A site with old data and old pages. A run writes the new data and builds new pages."""
    data = tmp_path / "web" / "data"
    pages = tmp_path / "web" / "out"
    for folder in (data, pages, tmp_path / "web" / "node_modules"):
        folder.mkdir(parents=True)
    (pages / "index.html").write_text("old page", encoding="utf-8")
    monkeypatch.setattr(site_data, "WEB_DATA_DIR", data)
    monkeypatch.setattr(update, "WEB_DIR", tmp_path / "web")
    monkeypatch.setattr(update, "OLD_PAGES_DIR", tmp_path / "data" / "old_pages")
    monkeypatch.setattr(update.shutil, "which", lambda _: "npm")
    write(OLD)
    monkeypatch.setattr(site_data, "main", lambda: write(NEW))
    build_ends_with(monkeypatch, 0)
    return tmp_path / "web"


def write(contents: dict[str, dict]) -> None:
    site_data.write_json_files(
        {site_data.WEB_DATA_DIR / name: content for name, content in contents.items()}
    )


def build_ends_with(monkeypatch: pytest.MonkeyPatch, code: int) -> None:
    """Stand in for npm: write a page, then succeed or fail."""

    def run(command: list[str], cwd: Path, **_) -> subprocess.CompletedProcess:
        (cwd / "out").mkdir()
        (cwd / "out" / "index.html").write_text("new page", encoding="utf-8")
        return subprocess.CompletedProcess(command, code, "Building", "Type error in page.tsx")

    monkeypatch.setattr(update.subprocess, "run", run)


def shown(site: Path) -> tuple[dict[str, dict], str]:
    """The data and the page a visitor would get."""
    data = {
        path.relative_to(site / "data").as_posix(): json.loads(path.read_text(encoding="utf-8"))
        for path in (site / "data").rglob("*.json")
    }
    return data, (site / "out" / "index.html").read_text(encoding="utf-8")


def fail_with(problem: BaseException):
    def main() -> None:
        raise problem

    return main


def test_an_update_changes_data_and_pages_and_says_what_is_new(site: Path, capsys) -> None:
    update.main([])
    assert shown(site) == (NEW, "new page")
    assert capsys.readouterr().out.splitlines() == [
        "The site is up to date: 2030 through week 16.",
        "New result: CIN 41, IND 23",
        "First in passing yards: Joe Burrow (was Kirk Cousins)",
    ]
    update.main([])
    assert capsys.readouterr().out.splitlines()[1:] == ["Nothing new since last time."]


@pytest.mark.parametrize(
    ("problem", "why"),
    [
        (
            SystemExit("Nothing was written. Duplicate plays: 1"),
            "Why: Duplicate plays: 1",
        ),
        (
            URLError("getaddrinfo failed"),
            "Why: A file could not be downloaded (<urlopen error getaddrinfo failed>)",
        ),
        (ValueError("No score for ['LA']"), "Why: No score for ['LA']"),
    ],
)
def test_a_failed_check_says_why_and_changes_nothing(
    site: Path, monkeypatch: pytest.MonkeyPatch, problem: BaseException, why: str
) -> None:
    monkeypatch.setattr(site_data, "main", fail_with(problem))
    with pytest.raises(SystemExit) as stopped:
        update.main([])
    assert str(stopped.value).splitlines() == [
        "The update stopped. The site keeps what it had: 2030 through week 15.",
        why,
    ]
    assert shown(site) == (OLD, "old page")


def test_pages_that_cannot_be_built_bring_back_the_old_site(
    site: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """New data under old pages would show two different weeks."""
    build_ends_with(monkeypatch, 1)
    with pytest.raises(SystemExit, match="Type error in page.tsx"):
        update.main([])
    assert shown(site) == (OLD, "old page")


def test_a_mistake_in_our_code_keeps_its_details(
    site: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    def half_done() -> None:
        write(NEW)
        raise KeyError("a column we misspelled")

    monkeypatch.setattr(site_data, "main", half_done)
    with pytest.raises(KeyError, match="misspelled"):
        update.main([])
    assert shown(site) == (OLD, "old page")


def test_the_last_good_pages_survive_a_run_that_was_cut_off(
    site: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """The laptop went off during a build, so the old pages were still set aside."""
    update.OLD_PAGES_DIR.parent.mkdir()
    (site / "out").rename(update.OLD_PAGES_DIR)
    (site / "out").mkdir()
    build_ends_with(monkeypatch, 1)
    with pytest.raises(SystemExit):
        update.main([])
    assert shown(site)[1] == "old page"


def test_the_pages_can_be_left_out(site: Path) -> None:
    update.main(["--data-only"])
    assert shown(site) == (NEW, "old page")


def test_the_first_run_has_nothing_to_compare_with(
    site: Path, monkeypatch: pytest.MonkeyPatch, capsys
) -> None:
    for path in (site / "data").rglob("*.json"):
        path.unlink()
    update.main(["--data-only"])
    assert "New result: HOU 17, PHI 13" in capsys.readouterr().out
    for path in (site / "data").rglob("*.json"):
        path.unlink()
    monkeypatch.setattr(site_data, "main", fail_with(SystemExit("Duplicate plays: 1")))
    with pytest.raises(SystemExit, match="The site has no data yet"):
        update.main([])
