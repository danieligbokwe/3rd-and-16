"""Prototype unit scores: offensive line, pass rush, run front, secondary, defense.

Reads:  nflverse files in DATA_DIR (pbp_{season}, advstats_week_{pass,rush}_{season}).
Writes: OUT_DIR/unit_scores_2026.csv and OUT_DIR/validation.csv.
Run:    python unit_scores.py DATA_DIR OUT_DIR
"""

import sys
from pathlib import Path

import duckdb
import numpy as np
import pandas as pd
from sklearn.linear_model import Ridge, RidgeCV
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

DATA_DIR, OUT_DIR = Path(sys.argv[1]), Path(sys.argv[2])
SEASONS = range(2018, 2027)
CURRENT = 2026
SPLIT_WEEK = 9
FIRST_TEST_SEASON = 2021
# Games' worth of shrinkage toward league average in the opponent adjustment
OPPONENT_ALPHA = 4.0
# Pro Football Reference keeps the Raiders as OAK before 2020; play-by-play uses LV
TEAM_FIX = "case when team = 'OAK' then 'LV' else team end"

# side: whose unit is graded. good: +1 if a high value is good for that unit.
METRICS = {
    "pressure": ("pressures", "dropbacks"),
    "sack": ("sacks", "dropbacks"),
    "hit": ("hits", "dropbacks"),
    "stuff": ("stuffs", "carries"),
    "line_yards": ("line_yards", "carries"),
    "before_contact": ("ybc", "pfr_carries"),
    "clean_epa": ("clean_epa", "clean_dropbacks"),
    "cpoe": ("cpoe_sum", "cpoe_n"),
    "explosive_pass": ("explosive", "clean_dropbacks"),
    "epa": ("epa_sum", "plays"),
    "rush_success": ("rush_success", "carries"),
}
UNITS = {
    "pass_block": ("off", -1, ["pressure", "sack", "hit"], "pressure"),
    "run_block": ("off", 1, ["line_yards", "stuff", "before_contact"], "rush_success"),
    "pass_rush": ("def", 1, ["pressure", "sack", "hit"], "pressure"),
    "run_front": ("def", -1, ["line_yards", "stuff", "before_contact"], "rush_success"),
    "secondary": ("def", -1, ["clean_epa", "cpoe", "explosive_pass"], "clean_epa"),
}


def load_team_games(season: int) -> pd.DataFrame:
    """One row per offense per game, with counts for every metric."""
    path = DATA_DIR
    return duckdb.sql(f"""
        with plays as (
            select *, qb_dropback = 1 as is_db,
                   rush_attempt = 1 and qb_scramble = 0 and qb_kneel = 0 and qb_dropback = 0 as is_run
            from '{path}/pbp_{season}.parquet'
            where season_type = 'REG' and play_type in ('pass', 'run') and epa is not null
        ),
        base as (
            select season, week, game_id, posteam as off, defteam as def,
                   max((posteam = home_team)::int) as home,
                   count(*) as plays, sum(epa) as epa_sum,
                   sum(is_db::int) as dropbacks, sum(sack) as sacks,
                   sum((is_run)::int) as carries,
                   sum((is_run and yards_gained <= 0)::int) as stuffs,
                   sum(case when is_run and success = 1 then 1 else 0 end) as rush_success,
                   -- Adjusted line yards: losses 120%, 0-4 full, 5-10 half, nothing past 10
                   sum(case when not is_run then 0
                            when yards_gained < 0 then 1.2 * yards_gained
                            when yards_gained <= 4 then yards_gained
                            else 4 + 0.5 * (least(yards_gained, 10) - 4) end) as line_yards,
                   sum((is_db and sack = 0 and qb_hit = 0)::int) as clean_dropbacks,
                   sum(case when is_db and sack = 0 and qb_hit = 0 then epa else 0 end) as clean_epa,
                   sum((is_db and sack = 0 and qb_hit = 0 and yards_gained >= 20)::int) as explosive,
                   sum(cpoe) as cpoe_sum, count(cpoe) as cpoe_n
            from plays group by all
        ),
        passing as (
            select game_id, {TEAM_FIX} as team, sum(times_pressured) as pressures, sum(times_hit) as hits
            from '{path}/advstats_week_pass_{season}.parquet' group by all
        ),
        rushing as (
            select game_id, {TEAM_FIX} as team, sum(carries) as pfr_carries,
                   sum(rushing_yards_before_contact) as ybc
            from '{path}/advstats_week_rush_{season}.parquet' group by all
        )
        select base.*, pressures, hits, pfr_carries, ybc
        from base
        left join passing on base.game_id = passing.game_id and base.off = passing.team
        left join rushing on base.game_id = rushing.game_id and base.off = rushing.team
    """).df()


def adjusted_ratings(games: pd.DataFrame, metric: str) -> dict[str, pd.Series]:
    """Rate every offense and defense on a metric, adjusted for opponents and home field.

    A ridge regression with one dummy per offense and per defense, weighted by plays.
    """
    num, den = METRICS[metric]
    rows = games[games[num].notna() & (games[den] > 0)]
    rate = rows[num] / rows[den]
    weight = rows[den] / rows[den].mean()
    X = pd.concat(
        [pd.get_dummies(rows["off"], prefix="off"), pd.get_dummies(rows["def"], prefix="def")], axis=1
    ).astype(float)
    X["home"] = rows["home"].astype(float) - 0.5
    coef = pd.Series(Ridge(alpha=OPPONENT_ALPHA).fit(X, rate, sample_weight=weight).coef_, X.columns)
    return {
        side: coef[coef.index.str.startswith(side + "_")].rename(lambda c: c.split("_", 1)[1])
        for side in ("off", "def")
    }


def raw_rate(games: pd.DataFrame, side: str, metric: str) -> pd.Series:
    """Plain season-to-date rate for a metric, no adjustment."""
    num, den = METRICS[metric]
    rows = games[games[num].notna()]
    totals = rows.groupby(side)[[num, den]].sum()
    return totals[num] / totals[den]


def zscore(s: pd.Series) -> pd.Series:
    return (s - s.mean()) / s.std()


def unit_features(games: pd.DataFrame) -> pd.DataFrame:
    """Z-scored, opponent-adjusted metrics for each team, one column per side and metric."""
    out = {}
    for metric in METRICS:
        for side, ratings in adjusted_ratings(games, metric).items():
            out[f"{side}_{metric}"] = zscore(ratings)
    return pd.DataFrame(out)


def corr(a: pd.Series, b: pd.Series) -> float:
    return float(np.corrcoef(a, b)[0, 1])


def main() -> None:
    """Train weights on past seasons, test on later ones, then score the current season."""
    team_games = {s: load_team_games(s) for s in SEASONS}

    halves, reliability = [], []
    for season in SEASONS:
        games = team_games[season]
        odd = unit_features(games[games["week"] % 2 == 1])
        even = unit_features(games[games["week"] % 2 == 0])
        if season != CURRENT:
            reliability.append((season, odd, even))
            early = games[games["week"] <= SPLIT_WEEK]
            late = games[games["week"] > SPLIT_WEEK]
            feats = unit_features(early).assign(season=season)
            for side in ("off", "def"):
                for metric in METRICS:
                    feats[f"late_{side}_{metric}"] = zscore(raw_rate(late, side, metric))
                    feats[f"early_raw_{side}_{metric}"] = zscore(raw_rate(early, side, metric))
            halves.append(feats)
    data = pd.concat(halves)

    results, models = [], {}
    units = dict(UNITS)
    units["defense"] = ("def", -1, None, "epa")
    all_def = [f"def_{m}" for m in ["pressure", "sack", "hit", "line_yards", "stuff",
                                    "before_contact", "clean_epa", "cpoe", "explosive_pass"]]
    for unit, (side, good, metrics, target) in units.items():
        cols = all_def if metrics is None else [f"{side}_{m}" for m in metrics]
        y_col = f"late_{side}_{target}"
        new_model = lambda: make_pipeline(StandardScaler(), RidgeCV(alphas=np.logspace(0, 4, 20)))

        preds = []
        for season in range(FIRST_TEST_SEASON, CURRENT):
            train, test = data[data.season < season], data[data.season == season]
            fit = new_model().fit(train[cols], train[y_col])
            preds.append(test.assign(pred=fit.predict(test[cols])))
        tested = pd.concat(preds)
        baseline = f"early_raw_{side}_{target}"

        # Resample team-seasons for a 95% interval on both correlations and their gap
        rng = np.random.default_rng(42)
        draws = np.array([
            (corr(s["pred"], s[y_col]), corr(s["pred"], s[y_col]) - corr(s[baseline], s[y_col]))
            for s in (tested.iloc[rng.integers(0, len(tested), len(tested))] for _ in range(2000))
        ])
        models[unit] = (new_model().fit(data[cols], data[y_col]), cols, good)
        rel = [corr(models[unit][0].predict(o[cols]), models[unit][0].predict(e.loc[o.index, cols]))
               for _, o, e in reliability]
        results.append({
            "unit": unit, "predicts": f"{target} in weeks 10+", "n": len(tested),
            "model_r": corr(tested["pred"], tested[y_col]),
            "lo": np.percentile(draws[:, 0], 2.5), "hi": np.percentile(draws[:, 0], 97.5),
            "raw_stat_r": corr(tested[baseline], tested[y_col]),
            "gap_lo": np.percentile(draws[:, 1], 2.5), "gap_hi": np.percentile(draws[:, 1], 97.5),
            "odd_even_r": np.mean(rel),
            "weights": dict(zip([c.split("_", 1)[1] for c in cols],
                                np.round(models[unit][0][-1].coef_, 2).tolist())),
        })
    validation = pd.DataFrame(results).round(2)
    validation.to_csv(OUT_DIR / "validation.csv", index=False)
    print(validation.drop(columns="weights").to_string())
    print(validation[["unit", "weights"]].to_string())

    games = team_games[CURRENT]
    games = games[games["week"] <= 15]
    feats = unit_features(games)
    scores = pd.DataFrame({
        unit: 100 + 15 * zscore(good * pd.Series(model.predict(feats[cols]), feats.index))
        for unit, (model, cols, good) in models.items()
    })
    # Equal halves until Daniel approves a weighting
    scores["offensive_line"] = 100 + 15 * zscore(scores["pass_block"] + scores["run_block"])
    scores["defensive_front"] = 100 + 15 * zscore(scores["pass_rush"] + scores["run_front"])
    scores = scores.round(0).astype(int).rename_axis("team")
    scores.to_csv(OUT_DIR / "unit_scores_2026.csv")
    print(scores.sort_values("offensive_line", ascending=False).to_string())
    print("missing PFR rows 2026:", int(games["pressures"].isna().sum()), "of", len(games))


if __name__ == "__main__":
    main()
