"""Put each division in the order the league does, tiebreakers included.

Reads: team_results (finished regular-season games) and each team's conference and division.
"""

from collections.abc import Collection, Iterator

import pandas as pd

WINS = {"W": 1.0, "T": 0.5, "L": 0.0}


class Season:
    """One season's finished games, set up so that teams can be compared."""

    def __init__(self, results: pd.DataFrame, teams: pd.DataFrame) -> None:
        games = results.assign(wins=results["result"].map(WINS))
        self.teams = teams
        self.games = {team: games[games["team"] == team] for team in teams.index}
        self.records = games.groupby("team")["wins"].agg(["sum", "count"])

    def share_won(self, team: str, opponents: Collection[str] | None = None) -> float | None:
        """Share of games won, a tie being half a win. None if there were no such games."""
        games = self.games[team]
        if opponents is not None:
            games = games[games["opponent"].isin(opponents)]
        return games["wins"].mean() if len(games) else None

    def opponents_share_won(self, team: str, beaten_only: bool = False) -> float:
        """Share of all their games that a team's opponents won. 0 if there were no opponents."""
        games = self.games[team]
        if beaten_only:
            games = games[games["result"] == "W"]
        records = self.records.loc[games["opponent"]].sum()
        return records["sum"] / records["count"] if len(games) else 0.0

    def net_points(self, team: str) -> float:
        """Points scored minus points allowed."""
        return float((self.games[team]["points"] - self.games[team]["opponent_points"]).sum())

    def rivals(self, team: str, group: str) -> list[str]:
        """Every team in the same division or conference."""
        return self.teams.index[self.teams[group] == self.teams.loc[team, group]].tolist()


def division_ranks(results: pd.DataFrame, teams: pd.DataFrame) -> dict[str, int]:
    """Each team's place in its division, 1 to 4, by share of games won.

    Args:
        results: One row per team per finished regular-season game.
        teams: Conference and division, indexed by team code.
    """
    season = Season(results, teams)
    ranks = {}
    for _, division in teams.groupby("division"):
        waiting = division.index.tolist()
        while waiting:
            # Rounded, here and below, so that float noise never separates level teams
            won = {team: round(season.share_won(team) or 0.0, 9) for team in waiting}
            best = max(won.values())
            first = break_tie([team for team in waiting if won[team] == best], season)
            waiting.remove(first)
            ranks[first] = len(division) - len(waiting)
    return ranks


def break_tie(tied: list[str], season: Season) -> str:
    """Which of the teams level on record comes first. Each time some drop out, start over."""
    while len(tied) > 1:
        for values in tiebreakers(tied, season):
            if None in values.values():
                continue  # Not all of them have played such a game yet
            best = max(round(value, 9) for value in values.values())
            left = [team for team in tied if round(values[team], 9) == best]
            if len(left) < len(tied):
                tied = left
                break
        else:
            return min(tied)  # Nothing separates them. The league would toss a coin
    return tied[0]


def tiebreakers(tied: list[str], season: Season) -> Iterator[dict[str, float | None]]:
    """The league's first six steps for a division, in order. Higher is better in each.

    No final order since 2002 has needed more than these. Early in a season some do, and then
    points decide.
    """
    shared = set.intersection(*(set(season.games[team]["opponent"]) for team in tied))
    yield {team: season.share_won(team, tied) for team in tied}
    yield {team: season.share_won(team, season.rivals(team, "division")) for team in tied}
    yield {team: season.share_won(team, shared) for team in tied}
    yield {team: season.share_won(team, season.rivals(team, "conference")) for team in tied}
    yield {team: season.opponents_share_won(team, beaten_only=True) for team in tied}
    yield {team: season.opponents_share_won(team) for team in tied}
    yield {team: season.net_points(team) for team in tied}
