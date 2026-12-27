"""Score every team's units for one season, on a scale where 100 is average.

Reads: team_games and the weights saved for that season.
Run:   uv run python -m models.unit_scores.scores
"""

import json
from collections.abc import Mapping

import pandas as pd

from models.unit_scores.definitions import CHARTED, COMBINED, MEASURES, UNITS
from models.unit_scores.ratings import team_features, zscore
from models.unit_scores.training import WEIGHTS_DIR
from pipeline.download import load_schedule
from pipeline.season import season_state, today_eastern
from pipeline.tables import load_team_games


def to_scale(values: pd.Series) -> pd.Series:
    """Put values on the site's scale: average 100, one standard deviation 15 points."""
    return 100 + 15 * zscore(values)


def unit_scores(games: pd.DataFrame, season: int) -> pd.DataFrame:
    """Score each unit from the games given: one row per team, one column per unit.

    Raises:
        ValueError: A game has no pressure counts yet, since those arrive later than plays.
    """
    waiting = set()
    for measure, charted in CHARTED.items():
        never_charted = games[charted].eq(0).fillna(False).astype(bool)
        still_to_come = games[MEASURES[measure][0]].isna() & ~never_charted
        waiting |= set(games.loc[still_to_come, "game_id"])
    if waiting:
        raise ValueError(f"No pressure counts yet for {sorted(waiting)}")
    weights = json.loads((WEIGHTS_DIR / f"{season}.json").read_text(encoding="utf-8"))
    return apply_weights(team_features(games), weights)


def apply_weights(features: pd.DataFrame, weights: Mapping[str, Mapping]) -> pd.DataFrame:
    """Turn adjusted ratings into unit scores: one row per team, one column per unit.

    Args:
        features: The adjusted ratings from team_features.
        weights: For each unit, how much each of its ratings counts.
    """
    scores = pd.DataFrame(
        {
            name: to_scale(unit.good * (features[list(weights[name])] @ pd.Series(weights[name])))
            for name, unit in UNITS.items()
        }
    )
    for name, (first, second) in COMBINED.items():
        scores[name] = to_scale(scores[first] + scores[second])
    return scores.rename_axis("team")


if __name__ == "__main__":
    state = season_state(load_schedule(), today_eastern())
    team_games = load_team_games(state.season)
    complete = team_games[team_games["week"] <= state.last_complete_week]
    table = unit_scores(complete, state.season).sort_values("offensive_line", ascending=False)
    # Scores cover the regular season only, so the label stops there too
    print(f"{state.season}, through week {complete['week'].max()}")
    print(table.round(0).astype(int).to_string())
