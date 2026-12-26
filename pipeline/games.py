"""List every game of the season for the Games tab: when it is, the score, and what to watch.

Decisions: D-008 (scores describe how a team has played, not how it will play), D-015 (a Games tab
with every game by date).

Reads: games and unit scores.
"""

from collections.abc import Collection

import pandas as pd

from pipeline.config import CANCELLED_GAMES
from pipeline.rankings import WeeklyScores, shown

# The unit on defense that lines up against each unit on offense
FACING_UNITS = {"pass_rush": "pass_block", "run_front": "run_block"}


def all_games(
    games: pd.DataFrame,
    scores: WeeklyScores,
    current_week: int,
    today: str,
    cancelled: Collection[str] = CANCELLED_GAMES,
) -> dict:
    """The contents of games.json.

    Args:
        games: Every game of the season, from sql/games.sql.
        scores: Unit scores through the last finished week.
        current_week: The first week that is not finished.
        today: Date as YYYY-MM-DD. Scores are in for games before this day.
        cancelled: game_ids that will never be played.
    """
    return {
        "season": scores.season,
        "through_week": scores.last_week,
        "scores_before": today,
        "games": [
            game_entry(game, scores, current_week)
            for game in games[~games["game_id"].isin(cancelled)].itertuples()
        ],
    }


def game_entry(game: tuple, scores: WeeklyScores, current_week: int) -> dict:
    """One game, played or not."""
    is_final = pd.notna(game.home_points)
    return {
        "id": game.game_id,
        "week": game.week,
        "round": game.game_type,
        "date": game.gameday,
        "kickoff": kickoff(game.gameday, game.gametime),
        "away": game.away_team,
        "home": game.home_team,
        "neutral": game.neutral,
        "stadium": None if pd.isna(game.stadium) else game.stadium,
        "away_points": shown(game.away_points),
        "home_points": shown(game.home_points),
        "overtime": game.overtime,
        "favorite": favorite(game.home_team, game.away_team, game.spread_line),
        "mismatch": (
            mismatch(game.home_team, game.away_team, scores)
            if game.week == current_week and not is_final
            else None
        ),
    }


def kickoff(day: str, time: str | float) -> str | None:
    """The exact moment of kickoff, in Eastern time. None until the league sets a time."""
    if pd.isna(time):
        return None
    return pd.Timestamp(f"{day} {time}", tz="America/New_York").isoformat()


def favorite(home: str, away: str, line: float) -> dict | None:
    """Who the betting line favors, and by how many points. No team means an even game.

    Args:
        home: The home team.
        away: The away team.
        line: Points the home team is favored by, below 0 for the away team. Missing if not set.
    """
    if pd.isna(line):
        return None
    team = None if line == 0 else home if line > 0 else away
    return {"team": team, "points": abs(line)}


def mismatch(home: str, away: str, scores: WeeklyScores) -> dict:
    """The two units facing each other whose scores are furthest apart, the better one first."""
    pairs = [
        sorted(((rushers, unit), (blockers, opposite)), key=lambda side: -scores.now.loc[side])
        for rushers, blockers in ((home, away), (away, home))
        for unit, opposite in FACING_UNITS.items()
    ]
    widest = max(pairs, key=lambda pair: scores.now.loc[pair[0]] - scores.now.loc[pair[1]])
    strong, weak = (
        {"team": team, "unit": unit, "rank": int(scores.ranks.loc[team, unit])}
        for team, unit in widest
    )
    return {"strong": strong, "weak": weak}
