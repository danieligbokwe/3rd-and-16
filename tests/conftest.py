"""Shared test data."""

import duckdb
import pandas as pd
import pytest

from pipeline.download import download_plays, load_schedule
from pipeline.tables import build_plays, connect


@pytest.fixture(scope="session")
def schedule() -> pd.DataFrame:
    """The real schedule, downloaded once per test run."""
    return load_schedule()


@pytest.fixture(scope="session")
def con_2026() -> duckdb.DuckDBPyConnection:
    """The trimmed 2026 plays, built from the real play-by-play."""
    return connect(build_plays(download_plays(2026), 2026))
