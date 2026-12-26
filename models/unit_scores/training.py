"""Learn how much each measure should count, and test it on later seasons.

Reads:  team_games for every finished season since 2018.
Writes: models/unit_scores/weights/{season}.json and models/unit_scores/validation.csv.
Run:    uv run python -m models.unit_scores.training   (once each summer, after the Super Bowl)
"""

import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.linear_model import RidgeCV
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

from models.unit_scores.definitions import MEASURES, UNITS, Unit
from models.unit_scores.ratings import plain_rate, team_features, zscore
from pipeline.config import FIRST_PRESSURE_SEASON
from pipeline.download import load_schedule
from pipeline.season import SeasonState, season_state, today_eastern
from pipeline.tables import load_team_games

FOLDER = Path(__file__).parent
WEIGHTS_DIR = FOLDER / "weights"

# Weeks 1 to 9 make the score; the rest of the season is what it tries to predict
SPLIT_WEEK = 9
# Seasons kept for training before the first test
MIN_TRAINING_SEASONS = 3
SEED = 42


def season_halves(games: pd.DataFrame) -> pd.DataFrame:
    """Early-season features beside late-season results, one row per team."""
    early, late = games[games["week"] <= SPLIT_WEEK], games[games["week"] > SPLIT_WEEK]
    table = team_features(early)
    for side in ("off", "def"):
        for measure in MEASURES:
            table[f"late_{side}_{measure}"] = zscore(plain_rate(late, side, measure))
            table[f"plain_{side}_{measure}"] = zscore(plain_rate(early, side, measure))
    return table.assign(season=games["season"].iloc[0])


def fit(rows: pd.DataFrame, unit: Unit) -> pd.Series:
    """Weights that best predict the unit's later results.

    Ridge regression, with the penalty picked by cross-validation (BA 810 Labs 5 to 7).
    """
    columns = [f"{unit.side}_{measure}" for measure in unit.inputs]
    model = make_pipeline(StandardScaler(), RidgeCV(alphas=np.logspace(0, 4, 20)))
    model.fit(rows[columns], rows[f"late_{unit.side}_{unit.target}"])
    # Undo the scaling, so the weights apply directly to the features
    return pd.Series(model[-1].coef_ / model[0].scale_, columns)


def correlation(a: pd.Series, b: pd.Series) -> float:
    """Pearson correlation: 0 means no link, 1 a perfect one."""
    return float(np.corrcoef(a, b)[0, 1])


def validate(halves: pd.DataFrame, unit: Unit) -> dict[str, float]:
    """Test a score on seasons after its training data, next to the plain stat.

    The 95% ranges come from resampling team-seasons (bootstrap).
    """
    seasons = sorted(halves["season"].unique())
    actual, plain = f"late_{unit.side}_{unit.target}", f"plain_{unit.side}_{unit.target}"
    parts = []
    for season in seasons[MIN_TRAINING_SEASONS:]:
        weights = fit(halves[halves["season"] < season], unit)
        test = halves[halves["season"] == season]
        parts.append(test.assign(predicted=test[weights.index] @ weights))
    tested = pd.concat(parts)

    rng = np.random.default_rng(SEED)
    score_draws, lead_draws = [], []
    for _ in range(2000):
        sample = tested.iloc[rng.integers(0, len(tested), len(tested))]
        score_r = correlation(sample["predicted"], sample[actual])
        score_draws.append(score_r)
        lead_draws.append(score_r - correlation(sample[plain], sample[actual]))
    score_low, score_high = np.percentile(score_draws, [2.5, 97.5])
    lead_low, lead_high = np.percentile(lead_draws, [2.5, 97.5])
    return {
        "team_seasons": len(tested),
        "score_r": correlation(tested["predicted"], tested[actual]),
        "score_r_low": score_low,
        "score_r_high": score_high,
        "plain_stat_r": correlation(tested[plain], tested[actual]),
        "lead_over_plain_low": lead_low,
        "lead_over_plain_high": lead_high,
    }


def odd_even_agreement(seasons: list[pd.DataFrame], unit: Unit, weights: pd.Series) -> float:
    """How well scores from odd weeks agree with scores from even weeks, averaged over seasons.

    Slightly generous, because the weights were fitted on these same seasons.
    """
    agreement = []
    for games in seasons:
        odd, even = (
            team_features(games[games["week"] % 2 == remainder])[weights.index] @ weights
            for remainder in (1, 0)
        )
        agreement.append(correlation(odd, even.loc[odd.index]))
    return float(np.mean(agreement))


def season_to_prepare(state: SeasonState) -> int:
    """The season that needs weights: the next one once the Super Bowl is over (D-004)."""
    return state.season + 1 if state.phase == "offseason" else state.season


def main(replace: bool = False) -> None:
    """Fit and test every unit on all seasons before the one being prepared.

    Weights stay frozen in season, so an existing file is kept unless `replace` is set.
    """
    target = season_to_prepare(season_state(load_schedule(), today_eastern()))
    weights_path = WEIGHTS_DIR / f"{target}.json"
    if weights_path.exists() and not replace:
        sys.exit(f"Weights for {target} already exist. Add --replace to fit them again.")

    seasons = [load_team_games(season) for season in range(FIRST_PRESSURE_SEASON, target)]
    halves = pd.concat(season_halves(games) for games in seasons)
    weights = {name: fit(halves, unit) for name, unit in UNITS.items()}
    saved = {name: values.round(4).to_dict() for name, values in weights.items()}
    WEIGHTS_DIR.mkdir(exist_ok=True)
    weights_path.write_text(json.dumps(saved, indent=2) + "\n", newline="\n")

    results = pd.DataFrame(
        {
            name: validate(halves, unit)
            | {"odd_even_r": odd_even_agreement(seasons, unit, weights[name])}
            for name, unit in UNITS.items()
        }
    ).T.astype({"team_seasons": int})
    results.round(3).rename_axis("unit").to_csv(FOLDER / "validation.csv", lineterminator="\n")
    print(results.round(2).to_string())


if __name__ == "__main__":
    main(replace="--replace" in sys.argv)
