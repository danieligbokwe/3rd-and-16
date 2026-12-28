"""Rank all 32 teams on each unit score, for the rankings pages.

Decisions: D-002 (the five units), D-003 (current season first), D-007 (how scores are made),
D-008 (they describe how a team has played, not how it will play).

Reads: team_games and the saved unit score weights.
"""

from dataclasses import dataclass
from decimal import ROUND_HALF_UP, Decimal

import pandas as pd

from models.unit_scores.definitions import CHARTED, COMBINED, UNITS
from models.unit_scores.ratings import plain_rate
from models.unit_scores.scores import unit_scores
from pipeline.config import TEAMS

# Scores from fewer games than this jump around too much to draw
FIRST_TREND_WEEK = 5

# The five ranked units in the order the site shows them. Each has the plain stats to print
# beside its score, and the measure from definitions.py behind each stat.
RANKED_UNITS = {
    "offensive_line": {"pressure_rate_allowed": "pressure", "run_success_rate": "rush_success"},
    "pass_rush": {"pressure_rate": "pressure", "sack_rate": "sack"},
    "defensive_front": {"pressure_rate": "pressure", "run_success_rate_allowed": "rush_success"},
    "secondary": {
        "clean_epa_allowed": "clean_epa",
        "explosive_pass_rate_allowed": "explosive_pass",
    },
    "defense": {"epa_per_play_allowed": "epa"},
}
# Expected points are shown as they are. Every other measure is a share, shown out of 100.
EPA_MEASURES = ("clean_epa", "epa")


@dataclass(frozen=True)
class WeeklyScores:
    """Every unit score as it stood after each recent week of one season."""

    season: int
    last_week: int
    first_trend_week: int
    # One row per team, one column per unit
    by_week: dict[int, pd.DataFrame]

    @property
    def now(self) -> pd.DataFrame:
        """The latest scores."""
        return self.by_week[self.last_week]

    @property
    def ranks(self) -> pd.DataFrame:
        """Each team's place on every unit, by the latest scores."""
        return self.now.apply(rank)


def weekly_scores(games: pd.DataFrame, season: int) -> WeeklyScores:
    """Score every unit after each week the site shows.

    Args:
        games: team_games for the finished weeks of one season.
        season: Which saved weights to use.

    Raises:
        ValueError: A team has no score.
    """
    last_week = int(games["week"].max())
    first_trend_week = min(FIRST_TREND_WEEK, last_week)
    # Movement needs last week's scores, even when that is too early to draw
    first_week = max(1, min(first_trend_week, last_week - 1))
    by_week = {
        week: unit_scores(games[games["week"] <= week], season)
        for week in range(first_week, last_week + 1)
    }
    unscored = sorted(TEAMS - set(by_week[last_week].dropna().index))
    if unscored:
        raise ValueError(f"No score for {unscored}")
    return WeeklyScores(season, last_week, first_trend_week, by_week)


def rank(scores: pd.Series) -> pd.Series:
    """1 for the highest score. Use unrounded scores, so teams shown as equal keep their order."""
    return scores.rank(ascending=False, method="first").astype(int)


def rank_with_ties(values: pd.Series, more_is_better: bool = True) -> pd.Series:
    """1 for the best number. Level ones share a place, and a missing one has none.

    Use unrounded numbers, so that only those that are really the same are level.
    """
    # Reached two ways, the same number can differ in its last digits: 0.1 + 0.2 is not quite 0.3
    return values.round(9).rank(ascending=not more_is_better, method="min")


def places_moved(before: pd.Series, now: pd.Series) -> pd.Series:
    """Places gained since the earlier scores: positive is up, negative is down."""
    return rank(before) - rank(now)


def round_for_site(value: float, decimals: int) -> float:
    """Round a number for display, with a 5 going up as in official stats.

    Python's own round() turns 6.25 into 6.2, the even one of the two. Adding 0.0 turns -0.0
    into 0.0.
    """
    exact = Decimal(f"{float(value):.9f}")  # Without float noise, which could tip a 5 either way
    return float(exact.quantize(Decimal(1).scaleb(-decimals), ROUND_HALF_UP)) + 0.0


def shown(value: float | None, decimals: int = 0) -> float | int | None:
    """A number as the site prints it: whole if it has no decimals, None if it is missing."""
    if pd.isna(value):
        return None
    rounded = round_for_site(value, decimals)
    return rounded if decimals else int(rounded)


def rankings(games: pd.DataFrame, scores: WeeklyScores) -> dict:
    """The contents of rankings.json.

    Args:
        games: The same team_games the scores were made from.
        scores: Unit scores by week.
    """
    return {
        "season": scores.season,
        "through_week": scores.last_week,
        "trend_from_week": scores.first_trend_week,
        "units": [unit_ranking(games, scores, unit) for unit in RANKED_UNITS],
    }


def games_left_out(games: pd.DataFrame, unit: str) -> list[dict]:
    """Games that some of the unit's measures go without, because nobody charted them (D-018)."""
    measures = {measure for part in COMBINED.get(unit, (unit,)) for measure in UNITS[part].inputs}
    flags = sorted({CHARTED[measure] for measure in measures & set(CHARTED)})
    at_home = games[games["home"] == 1]
    missing = at_home[(at_home[flags] == 0).any(axis=1)].sort_values(["week", "game_id"])
    return [
        {"week": int(game["week"]), "away": game["def"], "home": game["off"]}
        for game in missing.to_dict("records")
    ]


def unit_ranking(games: pd.DataFrame, scores: WeeklyScores, unit: str) -> dict:
    """One unit's ranking, with the plain stats beside it and a weekly trend."""
    now = scores.now
    ranks = rank(now[unit])
    before = scores.by_week.get(scores.last_week - 1)
    # A team with no earlier score is left out here, so the site gets null and not 0
    moved = {} if before is None else places_moved(before[unit], now[unit]).dropna().to_dict()

    parts = COMBINED.get(unit, ())
    side = UNITS[parts[0] if parts else unit].side
    stats = {}
    for name, measure in RANKED_UNITS[unit].items():
        values = plain_rate(games, side, measure)
        is_epa = measure in EPA_MEASURES
        stats[name] = {
            team: round_for_site(value if is_epa else 100 * value, 2 if is_epa else 1)
            for team, value in values.items()
        }

    trend_weeks = range(scores.first_trend_week, scores.last_week + 1)
    return {
        "key": unit,
        "parts": list(parts),
        "stats": list(stats),
        "games_left_out": games_left_out(games, unit),
        "teams": [
            {
                "team": team,
                "rank": int(ranks[team]),
                "moved": int(moved[team]) if team in moved else None,
                "score": round(now.loc[team, unit]),
                "parts": {part: round(now.loc[team, part]) for part in parts},
                "stats": {name: values[team] for name, values in stats.items()},
                "trend": [round(scores.by_week[week].loc[team, unit]) for week in trend_weeks],
            }
            for team in ranks.sort_values().index
        ],
    }
