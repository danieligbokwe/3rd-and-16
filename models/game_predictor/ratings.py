"""Rate every team as it stood before a given week.

Every rating is made from the rows that earlier_games() returns, so nothing from the week itself
or later can get in.

The settings below were picked on the seasons 2014 to 2019, before any season in the test.
"""

import pandas as pd
from sklearn.linear_model import Ridge

from models.unit_scores.definitions import MEASURES, Side
from models.unit_scores.ratings import adjusted_ratings, team_features

# What a game from last season counts for, next to 1 for a game from this season
LAST_SEASON_WEIGHT = 0.3
# How strongly point ratings are pulled toward average, in games' worth of evidence
POINTS_PULL = 8.0
# Expected points per dropback of a newcomer. From 2012 to 2019, passers with fewer than 150
# dropbacks behind them averaged -0.055, and all passers together 0.044.
NEWCOMER_EPA = -0.05
# How many dropbacks at a newcomer's level are mixed into every passer's average
PASSER_PULL = 100


def earlier_games(rows: pd.DataFrame, season: int, week: int) -> pd.DataFrame:
    """This season's rows from before the week, and all of last season's, with their weight.

    Early in a season nearly all the weight is on last season. By midseason most is on this one.
    """
    this_season = rows[(rows["season"] == season) & (rows["week"] < week)]
    last_season = rows[rows["season"] == season - 1]
    return pd.concat(
        [last_season.assign(weight=LAST_SEASON_WEIGHT), this_season.assign(weight=1.0)]
    )


def points_ratings(games: pd.DataFrame) -> pd.Series:
    """How many points better than average each team is, allowing for opponents and home field.

    Ridge regression on the final margin, with one column per team: 1 for the home team and -1 for
    the away team (BA 810 Lab 4).
    """
    played = games[games["margin"].notna()]
    home, away = (pd.get_dummies(played[side], dtype=float) for side in ("home", "away"))
    X = home.sub(away, fill_value=0).assign(home_edge=played["home_edge"])
    fit = Ridge(alpha=POINTS_PULL, fit_intercept=False)
    fit.fit(X, played["margin"], sample_weight=played["weight"])
    return pd.Series(fit.coef_, X.columns).drop("home_edge")


def epa_ratings(offense: pd.DataFrame) -> dict[Side, pd.Series]:
    """Expected points per play of each offense and defense, adjusted as in our unit scores."""
    return adjusted_ratings(discounted(offense, ["epa_sum", "plays"]), "epa")


def unit_ratings(team_games: pd.DataFrame) -> pd.DataFrame:
    """The adjusted ratings that our unit scores are made from: one row per team."""
    counts = sorted({column for pair in MEASURES.values() for column in pair})
    return team_features(discounted(team_games, counts))


def discounted(rows: pd.DataFrame, counts: list[str]) -> pd.DataFrame:
    """Shrink a game's counts by its weight.

    The rates stay the same, but a game with fewer plays counts for less in a rating.
    """
    return rows.assign(**{column: rows[column] * rows["weight"] for column in counts})


def passer_values(passers: pd.DataFrame) -> pd.Series:
    """Expected points per dropback of each passer, close to a newcomer's after only a few."""
    totals = discounted(passers, ["epa", "dropbacks"]).groupby("passer")[["epa", "dropbacks"]].sum()
    return (totals["epa"] + PASSER_PULL * NEWCOMER_EPA) / (totals["dropbacks"] + PASSER_PULL)


def usual_passing(passers: pd.DataFrame, values: pd.Series) -> pd.Series:
    """The average value of the passers behind each team's results so far."""
    weights = passers["dropbacks"] * passers["weight"]
    total = (weights * passers["passer"].map(values)).groupby(passers["team"]).sum()
    return total / weights.groupby(passers["team"]).sum()
