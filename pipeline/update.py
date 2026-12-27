"""Bring the site up to date with one command: fetch the newest files, check them, rebuild the site.

Decisions: D-004 (updates are automatic and reproducible).

Reads:  everything pipeline/site_data.py reads, and the data the site has now.
Writes: web/data/ and the pages in web/out/. If a step fails, both stay as they were.
Run:    uv run python -m pipeline.update              the whole update
        uv run python -m pipeline.update --data-only  without the pages
"""

import argparse
import json
import os
import shutil
import subprocess
from urllib.error import URLError

import duckdb

from pipeline import site_data
from pipeline.config import BUILD_DIR, ROOT

WEB_DIR = ROOT / "web"
# Where the old pages wait while the new ones are built
OLD_PAGES_DIR = BUILD_DIR / "old_pages"
# What stops an update without anything being wrong in our code: a failed check, a download that did
# not work, or a source file that no longer looks the way it did
STOPS = (SystemExit, OSError, ValueError, duckdb.Error)


def main(arguments: list[str] | None = None) -> None:
    """Run every step and say what is new. If one fails, say why and keep what the site had."""
    parser = argparse.ArgumentParser(description="Bring the site up to date.")
    parser.add_argument("--data-only", action="store_true", help="do not rebuild the pages")
    with_pages = not parser.parse_args(arguments).data_only

    old = read_data()
    try:
        site_data.main()
        if with_pages:
            build_pages()
    # Also when someone stops it by hand: new data under old pages would not match
    except BaseException as problem:
        put_back(old)
        if not isinstance(problem, STOPS):
            raise
        raise SystemExit(f"The update stopped. {kept(old)}\nWhy: {reason(problem)}") from None

    new = read_data()
    print("\n".join([f"The site is up to date: {covers(new)}.", *whats_new(old, new)]))


def read_data() -> dict[str, bytes]:
    """Every data file the site has now, by its path inside web/data/."""
    folder = site_data.WEB_DATA_DIR
    return {
        path.relative_to(folder).as_posix(): path.read_bytes() for path in folder.rglob("*.json")
    }


def put_back(old: dict[str, bytes]) -> None:
    """Undo a data update, one whole file at a time."""
    for name in read_data().keys() - old.keys():  # Pages of players who are new to the site
        (site_data.WEB_DATA_DIR / name).unlink()
    for name, contents in old.items():
        path = site_data.WEB_DATA_DIR / name
        if not path.exists() or path.read_bytes() != contents:
            partial = path.with_name(path.name + ".part")
            partial.parent.mkdir(parents=True, exist_ok=True)
            partial.write_bytes(contents)
            partial.replace(path)


def build_pages() -> None:
    """Build every page from the new data. If that fails, the old pages come back."""
    npm = shutil.which("npm")
    if npm is None or not (WEB_DIR / "node_modules").is_dir():
        raise SystemExit("Building the pages needs Node 24, and npm ci run once in web/")
    pages = WEB_DIR / "out"
    if OLD_PAGES_DIR.exists():  # The last run was cut off, so these are the last good pages
        shutil.rmtree(pages, ignore_errors=True)
    elif pages.exists():
        OLD_PAGES_DIR.parent.mkdir(parents=True, exist_ok=True)
        pages.rename(OLD_PAGES_DIR)

    # Next.js starts a worker for every processor, which takes more memory than a laptop has
    settings = {"CIRCLE_NODE_TOTAL": "4"} | os.environ
    build = subprocess.run(
        [npm, "run", "build"], cwd=WEB_DIR, env=settings, capture_output=True, encoding="utf-8"
    )
    if build.returncode:
        shutil.rmtree(pages, ignore_errors=True)
        if OLD_PAGES_DIR.exists():
            OLD_PAGES_DIR.rename(pages)
        last_lines = (build.stdout + build.stderr).strip().splitlines()[-15:]
        raise SystemExit("The pages could not be built.\n" + "\n".join(last_lines))
    shutil.rmtree(OLD_PAGES_DIR, ignore_errors=True)


def covers(files: dict[str, bytes]) -> str:
    """The season and week of the data, such as "2026 through week 15"."""
    players = json.loads(files["players.json"])
    return f"{players['season']} through week {players['through_week']}"


def kept(old: dict[str, bytes]) -> str:
    """What the site still shows after a failed update."""
    return f"The site keeps what it had: {covers(old)}." if old else "The site has no data yet."


def reason(problem: BaseException) -> str:
    """Why an update stopped, in words."""
    if isinstance(problem, URLError):
        return f"A file could not be downloaded ({problem})"
    return str(problem).removeprefix("Nothing was written. ")


def whats_new(old: dict[str, bytes], new: dict[str, bytes]) -> list[str]:
    """New results and changes in first place, one line each."""
    known, before = final_scores(old), first_places(old)
    results = [
        f"New result: {score}" for game, score in final_scores(new).items() if game not in known
    ]
    changes = [
        f"First in {what}: {who} (was {before[what]})"
        for what, who in first_places(new).items()
        if before.get(what, who) != who
    ]
    return (results + changes) or ["Nothing new since last time."]


def final_scores(files: dict[str, bytes]) -> dict[str, str]:
    """Every finished game in the Games tab, by id."""
    games = json.loads(files["games.json"])["games"] if files else []
    return {
        game["id"]: f"{game['away']} {game['away_points']}, {game['home']} {game['home_points']}"
        for game in games
        if game["home_points"] is not None
    }


def first_places(files: dict[str, bytes]) -> dict[str, str]:
    """Who is first on each list of the front page, and in each unit ranking."""
    if not files:
        return {}
    players, rankings = (json.loads(files[name]) for name in ("players.json", "rankings.json"))
    firsts = {
        f"{row['board']} {row['stat']}".replace("_", " "): " and ".join(
            players["players"][player["id"]]["name"]
            for player in row["players"]
            if player["rank"] == 1
        )
        for row in players["leaders"]
    }
    units = {unit["key"].replace("_", " "): unit["teams"][0]["team"] for unit in rankings["units"]}
    return firsts | units


if __name__ == "__main__":
    main()
