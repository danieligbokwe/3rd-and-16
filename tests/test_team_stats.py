"""Team stats and results match published numbers and add up across the league."""

import duckdb
import pandas as pd
import pytest

from pipeline.config import RAW_DIR, TEAMS
from pipeline.tables import plays_path, run_sql

# Published totals, 2026 through week 15. Official yards, plays and third downs count kneels and
# spikes, so the test adds those back.
PUBLISHED = pd.DataFrame(
    {
        "KC": [338, 239, 12, 17, 5193, 868, 73, 173],
        "BAL": [310, 366, 21, 13, 4725, 838, 56, 166],
        "SF": [427, 279, 15, 24, 5491, 851, 81, 159],
    },
    ["points", "allowed", "lost", "taken", "yards", "plays", "converted", "third_downs"],
)
# Games with an unusual fumble, and the turnovers published for each team
ODD_FUMBLES = [
    ("2026_13_PHI_ARI", {"ARI": 3, "PHI": 3}, "each side lost a fumble on one play"),
    ("2026_13_SF_NYG", {"NYG": 2, "SF": 1}, "an interception was fumbled straight back"),
    ("2026_03_HOU_IND", {"HOU": 0, "IND": 3}, "the defense fumbled but kept the ball"),
    ("2026_11_BAL_CAR", {"BAL": 4, "CAR": 1}, "the ball went out of the end zone"),
    ("2026_10_SF_DAL", {"DAL": 2, "SF": 0}, "only a later fumble was lost"),
]


@pytest.mark.parametrize("team", PUBLISHED)
def test_stats_match_published_totals(
    con_2026: duckdb.DuckDBPyConnection,
    games_2026: pd.DataFrame,
    stats_2026: pd.DataFrame,
    team: str,
) -> None:
    known = PUBLISHED[team]
    stats = stats_2026[stats_2026["team"] == team].set_index("side")
    offense, defense = stats.loc["offense"], stats.loc["defense"]
    assert (offense["games"], defense["games"]) == (14, 14)
    assert offense["points_per_game"] == pytest.approx(known["points"] / 14)
    assert defense["points_per_game"] == pytest.approx(known["allowed"] / 14)
    # Later stat corrections can shift the rest slightly
    assert 14 * offense["turnovers_per_game"] == pytest.approx(known["lost"], abs=1)
    assert 14 * defense["turnovers_per_game"] == pytest.approx(known["taken"], abs=1)

    counts = games_2026[games_2026["off"] == team].sum(numeric_only=True)
    plays, yards, third_downs = con_2026.execute(
        "select count(*), sum(yards_gained), sum((down = 3)::int) from plays "
        "where posteam = $1 and week <= 15 and play_type in ('qb_kneel', 'qb_spike')",
        [team],
    ).fetchall()[0]
    assert counts["yardage_plays"] + plays == pytest.approx(known["plays"], abs=3)
    assert counts["yards"] + yards == pytest.approx(known["yards"], abs=20)
    assert counts["third_downs_converted"] == pytest.approx(known["converted"], abs=2)
    assert counts["third_downs"] + third_downs == pytest.approx(known["third_downs"], abs=2)
    assert offense["yards_per_play"] == pytest.approx(counts["yards"] / counts["yardage_plays"])
    assert offense["third_down_rate"] == pytest.approx(
        100 * counts["third_downs_converted"] / counts["third_downs"]
    )


def test_expected_points_match_the_plays_themselves(
    con_2026: duckdb.DuckDBPyConnection, stats_2026: pd.DataFrame
) -> None:
    for side, column in [("offense", "posteam"), ("defense", "defteam")]:
        from_plays = con_2026.sql(
            f"select {column} as team, avg(epa) as epa_per_play, "
            "avg(epa) filter (qb_dropback = 1) as epa_per_pass, "
            "avg(epa) filter (qb_dropback = 0) as epa_per_run, "
            "100 * avg((epa > 0)::int) as success_rate "
            "from plays where week <= 15 and play_type in ('pass', 'run') group by 1 order by 1"
        ).df()
        shown = stats_2026[stats_2026["side"] == side].set_index("team")
        from_plays = from_plays.set_index("team")
        for name in from_plays.columns:
            assert shown[name].to_numpy() == pytest.approx(from_plays[name].to_numpy()), name


@pytest.mark.parametrize(("game", "turnovers", "why"), ODD_FUMBLES)
def test_turnovers_go_to_the_team_that_lost_the_ball(
    games_2026: pd.DataFrame, game: str, turnovers: dict[str, int], why: str
) -> None:
    rows = games_2026[games_2026["game_id"] == game].set_index("off")
    assert rows["turnovers"].to_dict() == turnovers, why


def test_a_second_fumble_counts_when_its_team_is_blank(games_2026: pd.DataFrame) -> None:
    """Files up to 2023 leave the team blank when one player fumbles twice on a play.

    That was so on 11 plays since 2018, and each of those lost balls was charged to nobody. In
    these games of 2026 one team also fumbled twice on a play, so without the second name they look
    the same.
    """
    games = ["2026_08_ATL_TB", "2026_09_LA_WAS", "2026_10_SF_DAL"]
    paths = {
        f"{kind}_path": (RAW_DIR / f"advstats_week_{kind}_2026.parquet").as_posix()
        for kind in ("pass", "rush")
    }
    with duckdb.connect() as con:
        plays = con.read_parquet(plays_path(2026).as_posix()).filter(f"game_id in {tuple(games)}")
        plays.project("* replace (null::varchar as fumbled_2_team)").create_view("plays")
        older = run_sql(con, "team_games", **paths)
    now = games_2026[games_2026["game_id"].isin(games)]
    columns = ["game_id", "off", "turnovers"]
    assert older[columns].to_numpy().tolist() == now[columns].to_numpy().tolist()


def test_kneels_and_spikes_count_nowhere(
    con_2026: duckdb.DuckDBPyConnection, games_2026: pd.DataFrame
) -> None:
    """The plays counted are every pass and run, and nothing else."""
    passes_and_runs, without_a_down = con_2026.sql(
        "select count(*), sum((down is null)::int) from plays "
        "where week <= 15 and play_type in ('pass', 'run') and qb_kneel = 0 and qb_spike = 0"
    ).fetchall()[0]
    assert games_2026["plays"].sum() == passes_and_runs
    assert (games_2026["dropbacks"] + games_2026["carries"] == games_2026["plays"]).all()
    # Only two-point tries have no down. They count for expected points but not for yards.
    assert without_a_down > 0
    assert (games_2026["plays"] - games_2026["yardage_plays"]).sum() == without_a_down


def test_what_one_side_gains_the_other_gives_up(stats_2026: pd.DataFrame) -> None:
    assert len(stats_2026) == 64 and set(stats_2026["team"]) == TEAMS
    assert stats_2026.notna().all().all()
    totals = (
        stats_2026.assign(
            points=stats_2026["points_per_game"] * stats_2026["games"],
            turnovers=stats_2026["turnovers_per_game"] * stats_2026["games"],
        )
        .groupby("side")[["points", "turnovers"]]
        .sum()
    )
    assert totals.loc["offense"].to_numpy() == pytest.approx(totals.loc["defense"].to_numpy())


def test_a_score_waits_until_the_day_after(
    con_2026: duckdb.DuckDBPyConnection, schedule: pd.DataFrame
) -> None:
    con_2026.register("schedule", schedule)
    for today, result in [("2026-12-21", None), ("2026-12-22", "L")]:
        games = run_sql(con_2026, "team_results", season=2026, today=today)
        chiefs = games[(games["team"] == "KC") & (games["week"] == 15)].iloc[0]
        assert (None if pd.isna(chiefs["result"]) else chiefs["result"]) == result
        assert pd.isna(chiefs["points"]) == (result is None)


def test_older_seasons_use_todays_raiders_code(
    con_2026: duckdb.DuckDBPyConnection, schedule: pd.DataFrame
) -> None:
    con_2026.register("schedule", schedule)
    games = run_sql(con_2026, "team_results", season=2019, today="2020-07-01")
    assert set(games["team"]) == set(games["opponent"]) == TEAMS
