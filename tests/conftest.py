"""Shared test data."""

import duckdb
import pandas as pd
import pytest

from pipeline.download import (
    PlayerFiles,
    download_past_seasons,
    download_player_files,
    download_plays,
    load_schedule,
)
from pipeline.player_pages import player_pages
from pipeline.players import all_players
from pipeline.rankings import WeeklyScores, weekly_scores
from pipeline.tables import (
    PageTables,
    add_player_games,
    build_plays,
    connect,
    load_team_games,
    player_page_tables,
    player_stats,
    run_sql,
)
from pipeline.teams import load_teams

# Week 15 of 2026 ended on Monday, December 21
DAY_AFTER_WEEK_15 = "2026-12-22"


@pytest.fixture(scope="session")
def schedule() -> pd.DataFrame:
    """The real schedule, downloaded once per test run."""
    return load_schedule()


@pytest.fixture(scope="session")
def con_2026() -> duckdb.DuckDBPyConnection:
    """The trimmed 2026 plays, built from the real play-by-play."""
    return connect(build_plays(download_plays(2026), 2026))


@pytest.fixture(scope="session")
def games_2026() -> pd.DataFrame:
    """What each offense did in each game, 2026 weeks 1 to 15."""
    games = load_team_games(2026)
    return games[games["week"] <= 15]


@pytest.fixture(scope="session")
def results_2026(con_2026: duckdb.DuckDBPyConnection, schedule: pd.DataFrame) -> pd.DataFrame:
    """Every 2026 game from each team's side, as known the day after week 15."""
    con_2026.register("schedule", schedule)
    return run_sql(con_2026, "team_results", season=2026, today=DAY_AFTER_WEEK_15)


@pytest.fixture(scope="session")
def stats_2026(
    con_2026: duckdb.DuckDBPyConnection, games_2026: pd.DataFrame, results_2026: pd.DataFrame
) -> pd.DataFrame:
    """Each team's season stats, 2026 weeks 1 to 15."""
    con_2026.register("team_games", games_2026)
    con_2026.register("team_results", results_2026)
    return run_sql(con_2026, "team_stats")


@pytest.fixture(scope="session")
def weekly_2026(games_2026: pd.DataFrame) -> WeeklyScores:
    """Unit scores after each week of 2026, up to week 15."""
    return weekly_scores(games_2026, 2026)


@pytest.fixture(scope="session")
def player_files_2026() -> PlayerFiles:
    """The real 2026 box scores, snap counts and roster, downloaded once per test run."""
    return download_player_files(2026)


@pytest.fixture(scope="session")
def player_games_2026(
    con_2026: duckdb.DuckDBPyConnection, player_files_2026: PlayerFiles
) -> pd.DataFrame:
    """What each player did in each game, 2026 weeks 1 to 15."""
    add_player_games(con_2026, player_files_2026, 15)
    return con_2026.sql("from player_games").df()


@pytest.fixture(scope="session")
def player_stats_2026(
    con_2026: duckdb.DuckDBPyConnection, player_games_2026: pd.DataFrame
) -> pd.DataFrame:
    """Each player's season, 2026 weeks 1 to 15."""
    return player_stats(con_2026, 15, DAY_AFTER_WEEK_15)


@pytest.fixture(scope="session")
def players_2026(
    player_stats_2026: pd.DataFrame, player_games_2026: pd.DataFrame, results_2026: pd.DataFrame
) -> dict:
    """players.json after 2026 week 15."""
    return all_players(player_stats_2026, player_games_2026, results_2026, 2026, 15)


@pytest.fixture(scope="session")
def page_tables_2026(
    con_2026: duckdb.DuckDBPyConnection, player_stats_2026: pd.DataFrame
) -> PageTables:
    """What the player pages are made from, 2026 weeks 1 to 15."""
    assert len(player_stats_2026)
    return player_page_tables(con_2026, download_past_seasons(2026), 2026, 15)


@pytest.fixture(scope="session")
def pages_2026(
    players_2026: dict, player_stats_2026: pd.DataFrame, page_tables_2026: PageTables
) -> dict:
    """player_pages.json after 2026 week 15."""
    return player_pages(players_2026, player_stats_2026, page_tables_2026)


@pytest.fixture(scope="session")
def con_2024() -> duckdb.DuckDBPyConnection:
    """A finished season with its player tables, to compare with final totals."""
    con = connect(build_plays(download_plays(2024), 2024))
    add_player_games(con, download_player_files(2024), 18)
    return con


@pytest.fixture(scope="session")
def player_stats_2024(con_2024: duckdb.DuckDBPyConnection) -> pd.DataFrame:
    """Each player's 2024 season."""
    return player_stats(con_2024, 18, "2025-01-10")


@pytest.fixture(scope="session")
def teams() -> pd.DataFrame:
    """The real team names and divisions."""
    return load_teams()
