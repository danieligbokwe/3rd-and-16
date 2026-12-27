"""The notebook's charts are valid pictures that name what they show."""

from xml.etree import ElementTree

import pandas as pd

from models.game_predictor.charts import (
    calibration_chart,
    range_chart,
    season_chart,
    with_range,
)


def test_charts_are_complete_pictures_with_their_labels() -> None:
    rows = pd.DataFrame(
        {
            "label": ["Ours & theirs", "Betting line"],
            "value": [0.63, 0.61],
            "low": [0.61, 0.59],
            "high": [0.65, 0.62],
            "ours": [True, False],
        }
    )
    groups = pd.DataFrame(
        {"expected": [0.55], "happened": [0.6], "low": [0.5], "high": [0.7], "games": [80]}
    )
    seasons = pd.DataFrame({"Ours": [0.6, 0.7], "Betting line": [0.5, 0.6]}, [2024, 2025])
    pictures = {
        "Ours & theirs": range_chart(rows, "Title", ("Betting line", 0.61), "{:.2f}".format),
        "80": calibration_chart(groups, "Title"),
        "Betting line": season_chart(seasons, "Title", "Ours"),
    }
    for label, picture in pictures.items():
        # Raises an error unless every tag is closed and every special character is escaped
        words = [element.text for element in ElementTree.fromstring(picture).iter()]
        assert "Title" in words and label in words
    assert with_range(rows, scale=100).tolist()[0] == "+63.0 (+61.0 to +65.0)"
