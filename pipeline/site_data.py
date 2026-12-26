"""Write the data files the website is built from.

Reads:  team_games, unit scores and team names for the current season.
Writes: web/data/offensive_line.json.
Run:    uv run python -m pipeline.site_data
"""

import json
from pathlib import Path

import pandas as pd

from models.unit_scores.ratings import plain_rate
from models.unit_scores.scores import unit_scores
from pipeline.checks import find_problems
from pipeline.config import RAW_DIR, RELEASES_URL, ROOT, TEAMS
from pipeline.download import download, load_schedule
from pipeline.season import season_state, today_eastern
from pipeline.tables import connect, load_team_games, plays_path

WEB_DATA_DIR = ROOT / "web" / "data"
# Scores from fewer games than this jump around too much to draw
FIRST_TREND_WEEK = 5


def rank(scores: pd.Series) -> pd.Series:
    """1 for the highest score. Use unrounded scores, so teams shown as equal keep their order."""
    return scores.rank(ascending=False, method="first").astype(int)


def places_moved(before: pd.Series, now: pd.Series) -> pd.Series:
    """Places gained since the earlier scores: positive is up, negative is down."""
    return rank(before) - rank(now)


def offensive_line(games: pd.DataFrame, season: int, teams: pd.DataFrame) -> dict:
    """The offensive line ranking, with the plain stats behind it and a weekly trend.

    Args:
        games: team_games for the finished weeks of one season.
        season: Which saved weights to use.
        teams: Names and colors, indexed by team code.
    """
    last_week = int(games["week"].max())
    first_trend_week = min(FIRST_TREND_WEEK, last_week)
    # Movement needs last week's scores, even when that is too early to draw
    first_week = max(1, min(first_trend_week, last_week - 1))
    by_week = {
        week: unit_scores(games[games["week"] <= week], season)
        for week in range(first_week, last_week + 1)
    }
    now = by_week[last_week]
    unscored = sorted(TEAMS - set(now.dropna().index))
    if unscored:
        raise ValueError(f"No score for {unscored}")

    ranks = rank(now["offensive_line"])
    # After week 1 there is nothing to compare with, so nobody has moved
    before = by_week.get(last_week - 1, now)
    moved = places_moved(before["offensive_line"], now["offensive_line"])
    pressure = plain_rate(games, "off", "pressure")
    run_success = plain_rate(games, "off", "rush_success")
    trend_weeks = range(first_trend_week, last_week + 1)

    rows = [
        {
            "rank": int(ranks[team]),
            "moved": int(moved[team]),
            "team": team,
            "name": teams.loc[team, "team_name"],
            "nickname": teams.loc[team, "team_nick"],
            "color": teams.loc[team, "team_color"],
            "score": round(now.loc[team, "offensive_line"]),
            "pass_block": round(now.loc[team, "pass_block"]),
            "run_block": round(now.loc[team, "run_block"]),
            "pressure_rate": round(pressure[team] * 100, 1),
            "run_success_rate": round(run_success[team] * 100, 1),
            "trend": [round(by_week[week].loc[team, "offensive_line"]) for week in trend_weeks],
        }
        for team in ranks.sort_values().index
    ]
    return {
        "season": season,
        "through_week": last_week,
        "trend_from_week": first_trend_week,
        "teams": rows,
    }


def write_json(data: dict, path: Path) -> None:
    """Save a data file, replacing the old one only once the new one is complete."""
    # A missing number would be written as NaN, which browsers cannot read, so refuse it
    text = json.dumps(data, indent=1, allow_nan=False)
    path.parent.mkdir(parents=True, exist_ok=True)
    partial = path.with_name(path.name + ".part")
    partial.write_text(text, encoding="utf-8", newline="\n")
    partial.replace(path)


def main() -> None:
    """Check the current season, then write the site's data.

    Any error stops the run before the file is replaced, so the last good version stays.
    """
    schedule = load_schedule()
    state = season_state(schedule, today_eastern())
    if state.last_complete_week == 0:
        raise SystemExit(f"Nothing was written. Week 1 of {state.season} is not finished yet.")

    games = load_team_games(state.season)
    with connect(plays_path(state.season)) as con:
        problems = find_problems(con, schedule, state)
    if problems:
        raise SystemExit("Nothing was written. " + " ".join(problems))

    names = "teams_colors_logos.csv"
    teams = pd.read_csv(
        download(f"{RELEASES_URL}/teams/{names}", RAW_DIR / names), index_col="team_abbr"
    )
    complete = games[games["week"] <= state.last_complete_week]
    data = offensive_line(complete, state.season, teams)
    out = WEB_DATA_DIR / "offensive_line.json"
    write_json(data, out)
    print(f"{out}: {data['season']} through week {data['through_week']}")


if __name__ == "__main__":
    main()
