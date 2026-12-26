"""Rate every offense and defense on each measure, adjusted for who they played."""

import pandas as pd
from sklearn.linear_model import Ridge

from models.unit_scores.definitions import MEASURES, Side

# How strongly ratings are pulled toward average, in games' worth of evidence.
# Set by hand in version 1 (D-007), not tuned.
OPPONENT_ALPHA = 4.0


def zscore(values: pd.Series) -> pd.Series:
    """Distance from the average, in standard deviations."""
    return (values - values.mean()) / values.std()


def plain_rate(games: pd.DataFrame, side: Side, measure: str) -> pd.Series:
    """Season-to-date rate for each team, with no adjustment."""
    top, bottom = MEASURES[measure]
    totals = games[games[top].notna()].groupby(side)[[top, bottom]].sum()
    return totals[top] / totals[bottom]


def adjusted_ratings(games: pd.DataFrame, measure: str) -> dict[Side, pd.Series]:
    """Rate each offense and defense on one measure, allowing for opponents and home field.

    Ridge regression with one 0/1 column per offense and per defense (BA 810 Lab 4).
    Each game counts in proportion to its plays.
    """
    top, bottom = MEASURES[measure]
    rows = games[games[top].notna() & (games[bottom] > 0)]
    X = pd.get_dummies(rows[["off", "def"]], prefix=["off", "def"], dtype=float)
    X["home"] = rows["home"]
    fit = Ridge(alpha=OPPONENT_ALPHA).fit(
        X, rows[top] / rows[bottom], sample_weight=rows[bottom] / rows[bottom].mean()
    )
    coef = pd.Series(fit.coef_, X.columns)
    return {
        side: coef[coef.index.str.startswith(f"{side}_")].rename(lambda c: c.split("_", 1)[1])
        for side in ("off", "def")
    }


def team_features(games: pd.DataFrame) -> pd.DataFrame:
    """Adjusted ratings in standard deviations: one row per team, columns like off_pressure."""
    return pd.DataFrame(
        {
            f"{side}_{measure}": zscore(ratings)
            for measure in MEASURES
            for side, ratings in adjusted_ratings(games, measure).items()
        }
    )
