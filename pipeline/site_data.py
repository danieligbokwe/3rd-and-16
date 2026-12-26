"""Write the data files the website is built from.

Decisions: D-003 (current season first), D-011 (team colors), D-012 (team pages), D-014 (player
front page), D-015 (Games tab).

Reads:  plays, team_games, unit scores, player stats, the schedule and team names for the current
        season, and player totals of the seasons before it.
Writes: rankings.json, teams.json, players.json, player_pages.json and games.json in web/data/.
Run:    uv run python -m pipeline.site_data
"""

import json
from pathlib import Path

from pipeline.checks import (
    find_page_problems,
    find_player_problems,
    find_problems,
    find_unusual_numbers,
)
from pipeline.config import ROOT
from pipeline.download import download_past_seasons, download_player_files, load_schedule
from pipeline.games import all_games
from pipeline.player_pages import player_pages
from pipeline.players import all_players
from pipeline.rankings import rankings, weekly_scores
from pipeline.season import season_state, today_eastern
from pipeline.tables import (
    add_player_games,
    connect,
    load_team_games,
    player_page_tables,
    player_stats,
    plays_path,
    run_sql,
)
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

    team_games = load_team_games(state.season)
    complete = team_games[team_games["week"] <= state.last_complete_week]
    with connect(plays_path(state.season)) as con:
        con.register("schedule", schedule)
        con.register("team_games", complete)
        # Averages mean little until every game is there, so those checks come second
        stop_if(find_problems(con, schedule, state) or find_unusual_numbers(con))
        add_player_games(con, download_player_files(state.season), state.last_complete_week)
        stop_if(find_player_problems(con, state.last_complete_week))

        results = run_sql(con, "team_results", season=state.season, today=today)
        con.register("team_results", results)
        team_stats = run_sql(con, "team_stats")
        games = run_sql(con, "games", season=state.season)
        player_games = con.sql("from player_games").df()
        stats = player_stats(con, state.last_complete_week, today)
        page_tables = player_page_tables(
            con, download_past_seasons(state.season), state.season, state.last_complete_week
        )

    scores = weekly_scores(complete, state.season)
    # In the offseason the last complete week is a playoff one, but the stats stop before those
    week = scores.last_week
    files = {
        "rankings.json": rankings(complete, scores),
        "teams.json": team_pages(load_teams(), team_stats, results, scores),
        "games.json": all_games(games, scores, state.last_complete_week + 1, today),
    }
    players = all_players(stats, player_games, results, state.season, week)
    pages = player_pages(players, stats, page_tables)
    stop_if(find_page_problems(players, pages))
    files |= {"players.json": players, "player_pages.json": pages}
    write_json_files({WEB_DATA_DIR / name: contents for name, contents in files.items()})
    print(f"{WEB_DATA_DIR}: {state.season} through week {week}")


def stop_if(problems: list[str]) -> None:
    """End the run with a message if a check found something."""
    if problems:
        raise SystemExit("Nothing was written. " + ". ".join(problems))


if __name__ == "__main__":
    main()
