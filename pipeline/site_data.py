"""Write the data files the website is built from.

Decisions: D-003 (current season first), D-011 (team colors), D-012 (team pages).

Reads:  plays, team_games, unit scores, the schedule and team names for the current season.
Writes: web/data/rankings.json and web/data/teams.json.
Run:    uv run python -m pipeline.site_data
"""

import json
from pathlib import Path

from pipeline.checks import find_problems, find_unusual_numbers
from pipeline.config import ROOT
from pipeline.download import load_schedule
from pipeline.rankings import rankings, weekly_scores
from pipeline.season import season_state, today_eastern
from pipeline.tables import connect, load_team_games, plays_path, run_sql
from pipeline.team_pages import team_pages
from pipeline.teams import load_teams

WEB_DATA_DIR = ROOT / "web" / "data"


def write_json_files(files: dict[Path, dict]) -> None:
    """Save data files together, replacing old ones only once every new one is complete."""
    # A missing number would be written as NaN, which browsers cannot read, so refuse it
    texts = {path: json.dumps(data, indent=1, allow_nan=False) for path, data in files.items()}
    partials = {}
    for path, text in texts.items():
        path.parent.mkdir(parents=True, exist_ok=True)
        partials[path] = path.with_name(path.name + ".part")
        partials[path].write_text(text, encoding="utf-8", newline="\n")
    for path, partial in partials.items():
        partial.replace(path)


def main() -> None:
    """Check the current season, then write the site's data.

    Any error stops the run before a file is replaced, so the last good version stays.
    """
    schedule = load_schedule()
    today = today_eastern()
    state = season_state(schedule, today)
    if state.last_complete_week == 0:
        raise SystemExit(f"Nothing was written. Week 1 of {state.season} is not finished yet.")

    games = load_team_games(state.season)
    complete = games[games["week"] <= state.last_complete_week]
    with connect(plays_path(state.season)) as con:
        con.register("schedule", schedule)
        con.register("team_games", complete)
        # Averages mean little until every game is there, so those checks come second
        problems = find_problems(con, schedule, state) or find_unusual_numbers(con)
        if problems:
            raise SystemExit("Nothing was written. " + ". ".join(problems))
        results = run_sql(con, "team_results", season=state.season, today=today)
        con.register("team_results", results)
        stats = run_sql(con, "team_stats")

    scores = weekly_scores(complete, state.season)
    write_json_files(
        {
            WEB_DATA_DIR / "rankings.json": rankings(complete, scores),
            WEB_DATA_DIR / "teams.json": team_pages(load_teams(), stats, results, scores),
        }
    )
    print(f"{WEB_DATA_DIR}: {state.season} through week {scores.last_week}")


if __name__ == "__main__":
    main()
