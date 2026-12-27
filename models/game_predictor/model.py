"""Turn a game's inputs into a margin and a win chance.

The options differ in what they look at. Each works in two steps: a linear regression adds the
inputs up to a margin (BA 810 Lab 2), and a logistic regression turns that margin into a chance
(Lab 3). So every input has one weight, in points, that can be read and explained.
"""

from dataclasses import dataclass

import pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.linear_model import LinearRegression, LogisticRegression

EXPECTED_POINTS = ("offense_edge", "defense_edge")
UNITS = tuple(
    f"unit_{unit}_edge"
    for unit in ("offensive_line", "pass_rush", "defensive_front", "secondary", "defense")
)
SEED = 42


@dataclass(frozen=True)
class Option:
    """A candidate for the game predictor. The betting line is never one of its inputs."""

    label: str
    inputs: tuple[str, ...]
    # The simpler method that shows what the extra inputs are worth
    compared_with: str = "home_team"
    boosted: bool = False
    # Learn only from games that have these columns too, for a fair comparison
    rows_with: tuple[str, ...] = ()

    @property
    def uses_units(self) -> bool:
        """Whether it looks at our unit scores, which take longer to prepare."""
        return any(name in UNITS for name in self.inputs)


POINTS = ("home_edge", "points_edge")
QUARTERBACK = (*POINTS, "passer_edge")

# From simple to stronger. Which inputs to use was settled on the seasons 2014 to 2019
OPTIONS = {
    "points": Option("Points rating", POINTS),
    "unit_scores": Option("Our unit scores", ("home_edge", *UNITS), "points"),
    "quarterback": Option("Points rating and quarterback", QUARTERBACK, "points"),
}
# Tested as well, to see if anything else helps
VARIANTS = {
    "rest": Option("With days of rest", (*QUARTERBACK, "rest_edge"), "quarterback"),
    "expected_points": Option(
        "Expected points instead of points", ("home_edge", *EXPECTED_POINTS), "points"
    ),
    "everything": Option("With expected points", (*QUARTERBACK, *EXPECTED_POINTS), "quarterback"),
    "boosting": Option(
        "Boosting instead of regression",
        (*QUARTERBACK, *EXPECTED_POINTS),
        "everything",
        boosted=True,
    ),
    "with_units": Option("With our unit scores", (*QUARTERBACK, *UNITS), "since_units"),
    "since_units": Option(
        "Trained only since 2018, like the unit scores", QUARTERBACK, "quarterback", rows_with=UNITS
    ),
}


@dataclass(frozen=True)
class Predictor:
    """A trained option."""

    inputs: tuple[str, ...]
    margin_model: LinearRegression | HistGradientBoostingRegressor
    chance_model: LogisticRegression

    def predict(self, games: pd.DataFrame) -> pd.DataFrame:
        """The home team's chance to win, and the points it should win by (below 0: lose by).

        The chance follows from the margin, so the two never name different winners.
        """
        points = self.margin_model.predict(games[list(self.inputs)])
        chance = self.chance_model.predict_proba(points.reshape(-1, 1))[:, 1]
        return pd.DataFrame({"chance": chance, "points": points}, games.index)

    def points_per_input(self) -> pd.Series:
        """How many points of margin one unit of each input is worth. Not for boosting."""
        return pd.Series(self.margin_model.coef_, list(self.inputs))

    def reasons(self, games: pd.DataFrame) -> pd.DataFrame:
        """How many points each input adds for the home team. Together they are the margin."""
        return games[list(self.inputs)] * self.points_per_input()


def train(games: pd.DataFrame, option: Option) -> Predictor:
    """Learn from finished games.

    Neither step has a constant, so two equal teams at a neutral site get 0 points and 50%.
    """
    inputs = list(option.inputs)
    known = games.dropna(subset=["margin", *inputs, *option.rows_with])
    margin_model = _boosting() if option.boosted else LinearRegression(fit_intercept=False)
    margin_model.fit(known[inputs], known["margin"])
    # Nobody wins a tie, so ties can only teach the margin
    decided = known[known["margin"] != 0]
    points = margin_model.predict(decided[inputs]).reshape(-1, 1)
    chance_model = LogisticRegression(fit_intercept=False).fit(points, decided["margin"] > 0)
    return Predictor(option.inputs, margin_model, chance_model)


def _boosting() -> HistGradientBoostingRegressor:
    # The best of 16 combinations on 2014 to 2019
    return HistGradientBoostingRegressor(
        learning_rate=0.06,
        max_iter=60,
        max_leaf_nodes=4,
        min_samples_leaf=40,
        l2_regularization=10,
        random_state=SEED,
    )
