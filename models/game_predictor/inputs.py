"""Describe every game by what was known before kickoff.

An edge compares the two teams: above 0 it favors the home team, below 0 the away team.
"""

from collections.abc import Mapping

import pandas as pd

from models.game_predictor.data import Tables
from models.game_predictor.ratings import (
    NEWCOMER_EPA,
    earlier_games,
    epa_ratings,
    passer_values,
    points_ratings,
    unit_ratings,
    usual_passing,
)
from models.unit_scores.scores import apply_weights

# The first season of a table has no season before it to lean on, so its first weeks are skipped
FIRST_RATED_WEEK = 5


def game_inputs(tables: Tables) -> pd.DataFrame:
    """Every game with enough games before it: the columns of predictor_games, and its edges."""
    weeks = rated_weeks(tables.games, since=tables.games)
    return pd.concat([week_inputs(tables, season, week) for season, week in weeks])


def rated_weeks(games: pd.DataFrame, since: pd.DataFrame) -> list[tuple[int, int]]:
    """Every season and week with enough earlier games in the table that ratings are made from."""
    first = (since["season"].min(), FIRST_RATED_WEEK)
    weeks = games[["season", "week"]].drop_duplicates().itertuples(index=False, name=None)
    return [week for week in weeks if week >= first]


def week_inputs(tables: Tables, season: int, week: int) -> pd.DataFrame:
    """One week's games, with the edges as they stood before its first kickoff."""
    games = tables.games[(tables.games["season"] == season) & (tables.games["week"] == week)]
    points = points_ratings(earlier_games(tables.games, season, week))
    epa = epa_ratings(earlier_games(tables.offense, season, week))
    passers = earlier_games(tables.passers, season, week)
    values = passer_values(passers)
    usual = usual_passing(passers, values)
    changes = {
        f"{side}_passer_change": passer_change(games[f"{side}_passer"], games[side], values, usual)
        for side in ("home", "away")
    }
    return games.assign(
        points_edge=edge(games, points),
        offense_edge=edge(games, epa["off"]),
        # A good defense allows fewer expected points, so turn the sign around
        defense_edge=-edge(games, epa["def"]),
        passer_edge=changes["home_passer_change"] - changes["away_passer_change"],
        **changes,
    )


def edge(games: pd.DataFrame, ratings: pd.Series) -> pd.Series:
    """The home team's rating minus the away team's."""
    return games["home"].map(ratings) - games["away"].map(ratings)


def passer_change(
    starters: pd.Series, teams: pd.Series, values: pd.Series, usual: pd.Series
) -> pd.Series:
    """How much better the listed starter has been than the passers behind the team's results.

    About 0 for a team that has had the same passer all along, and below 0 for most backups.
    With no starter listed yet it is 0, as if nothing changes.
    """
    change = starters.map(values).fillna(NEWCOMER_EPA) - teams.map(usual)
    return change.where(starters.notna(), 0.0)


def weekly_unit_ratings(tables: Tables) -> pd.DataFrame:
    """The ratings behind our unit scores: one row per team before each week since 2018."""
    weeks = {
        (season, week): unit_ratings(earlier_games(tables.team_games, season, week))
        for season, week in rated_weeks(tables.games, since=tables.team_games)
    }
    return pd.concat(weeks, names=["season", "week", "team"])


def add_unit_edges(
    games: pd.DataFrame, ratings: pd.DataFrame, weights: Mapping[str, Mapping]
) -> pd.DataFrame:
    """Add an edge for each unit score, such as unit_defense_edge. Blank before 2018 week 5."""
    scores = pd.concat(
        {
            week: apply_weights(teams.droplevel(["season", "week"]), weights)
            for week, teams in ratings.groupby(level=["season", "week"])
        }
    )
    home, away = (
        scores.reindex(pd.MultiIndex.from_frame(games[["season", "week", side]])).to_numpy()
        for side in ("home", "away")
    )
    edges = pd.DataFrame(home - away, games.index, scores.columns)
    return games.join(edges.add_prefix("unit_").add_suffix("_edge"))
