"""Shared test data."""

import pandas as pd
import pytest

from pipeline.download import load_schedule


@pytest.fixture(scope="session")
def schedule() -> pd.DataFrame:
    """The real schedule, downloaded once per test run."""
    return load_schedule()
