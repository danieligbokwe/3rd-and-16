"""Gather what each team's page shows: colors, record, unit scores, season stats and games.

Decisions: D-011 (all of a team's main colors), D-012 (a page for every team).

Reads: team_stats, team_results, unit scores, team names and team colors.
"""

import pandas as pd

from pipeline.config import CANCELLED_GAMES
from pipeline.rankings import WeeklyScores, rank, round_for_site
from pipeline.standings import division_ranks
from pipeline.teams import load_colors, slug

# The stats in the order the site shows them, with the decimals it shows for each. Keeping more
# here would round a number twice: 5.446 to 5.45, then to 5.5.
# Definitions are in sql/team_stats.sql.
STATS = {
    "points_per_game": 1,
    "yards_per_play": 1,
    "epa_per_play": 2,
    "epa_per_pass": 2,
    "epa_per_run": 2,
    "success_rate": 1,
    "third_down_rate": 1,
    "turnovers_per_game": 1,
}


def team_pages(
    teams: pd.DataFrame, stats: pd.DataFrame, results: pd.DataFrame, scores: WeeklyScores
) -> dict:
    """The contents of teams.json.

    Args:
        teams: Names and divisions, indexed by team code.
        stats: team_stats for the finished weeks.
        results: team_results for the same season.
        scores: Unit scores for the same weeks.

    Raises:
        ValueError: A team's plays and its schedule cover different games.
    """
    finished = results["result"].notna()
    season_games = results[finished & (results["game_type"] == "REG")].sort_values("week")
    played = season_games[season_games["week"] <= scores.last_week]
    # Final, but others that week are not. Shown now, and counted once the whole week is over.
    uncounted = season_games[season_games["week"] > scores.last_week]
    upcoming = results[~finished & ~results["game_id"].isin(CANCELLED_GAMES)]

    games_with_stats = stats[stats["side"] == "offense"].set_index("team")["games"]
    games_played = played["team"].value_counts()
    different = [team for team in teams.index if games_with_stats[team] != games_played.get(team)]
    if different:
        raise ValueError(f"The plays and the schedule cover different games for {different}")

    colors = load_colors()
    places = division_ranks(played, teams)
    stat_lines = ranked_stats(stats)
    score_ranks = scores.now.apply(rank)
    return {
        "season": scores.season,
        "through_week": scores.last_week,
        "teams": [
            {
                "team": team.Index,
                "slug": slug(team.name),
                "name": team.name,
                "nickname": team.nickname,
                "conference": team.conference,
                "division": team.division,
                "colors": colors[team.Index],
                "record": record(played[played["team"] == team.Index]),
                "division_rank": places[team.Index],
                "scores": {
                    unit: {
                        "score": round(scores.now.loc[team.Index, unit]),
                        "rank": int(score_ranks.loc[team.Index, unit]),
                    }
                    for unit in scores.now.columns
                },
                "stats": stat_lines[team.Index],
                "games": game_list(played[played["team"] == team.Index]),
                "uncounted_games": game_list(uncounted[uncounted["team"] == team.Index]),
                "next_game": next_game(upcoming[upcoming["team"] == team.Index]),
            }
            for team in teams.sort_values("name").itertuples()
        ],
    }


def ranked_stats(stats: pd.DataFrame) -> dict[str, list[dict]]:
    """Each team's stats with their ranks: offense first, then what the defense allowed."""
    lines = {team: [] for team in stats["team"]}
    for side in ("offense", "defense"):
        table = stats[stats["side"] == side].set_index("team")
        for name, decimals in STATS.items():
            # Offenses want more and defenses want less. Turnovers are the other way around.
            more_is_better = (side == "offense") != (name == "turnovers_per_game")
            # Teams with the same number share a place, so drop any float noise first
            ranks = table[name].round(9).rank(ascending=not more_is_better, method="min")
            for team, value in table[name].items():
                lines[team].append(
                    {
                        "key": name,
                        "group": side,
                        "value": round_for_site(value, decimals),
                        "rank": int(ranks[team]),
                    }
                )
    return lines


def record(games: pd.DataFrame) -> dict[str, int]:
    """Wins, losses and ties in the games given."""
    results = {"wins": "W", "losses": "L", "ties": "T"}
    return {name: int((games["result"] == letter).sum()) for name, letter in results.items()}


def game_list(games: pd.DataFrame) -> list[dict]:
    """One entry per game played, in the order given."""
    return [
        {
            "week": int(game.week),
            "opponent": game.opponent,
            "home": bool(game.home),
            "points": int(game.points),
            "opponent_points": int(game.opponent_points),
            "result": game.result,
        }
        for game in games.itertuples()
    ]


def next_game(upcoming: pd.DataFrame) -> dict | None:
    """The first game a team has yet to finish, or None when it has none left."""
    if upcoming.empty:
        return None
    game = upcoming.sort_values(["gameday", "week"]).iloc[0]
    return {
        "week": int(game["week"]),
        "date": game["gameday"],
        "opponent": game["opponent"],
        "home": bool(game["home"]),
    }
