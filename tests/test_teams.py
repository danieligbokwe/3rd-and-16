"""Every team has its real name, one address and all of its main colors (D-011)."""

import itertools
from pathlib import Path

import pandas as pd
import pytest

from pipeline import teams as teams_module
from pipeline.config import TEAMS
from pipeline.teams import COLORS_PATH, load_colors, slug


def rgb(color: str) -> tuple[int, int, int]:
    return int(color[1:3], 16), int(color[3:5], 16), int(color[5:7], 16)


def test_every_team_has_two_to_four_colors_that_look_different() -> None:
    colors = load_colors()
    assert set(colors) == TEAMS
    for team, entries in colors.items():
        assert 2 <= len(entries) <= 4
        assert len({entry["name"] for entry in entries}) == len(entries)
        for one, other in itertools.combinations([rgb(entry["hex"]) for entry in entries], 2):
            gap = sum((a - b) ** 2 for a, b in zip(one, other, strict=True)) ** 0.5
            assert gap > 60, f"{team} has two colors that are nearly the same"


def test_the_two_orange_teams_do_not_look_alike() -> None:
    """On paper the Bengals and Broncos have the same orange (D-016)."""
    colors = load_colors()
    bengals, broncos = colors["CIN"], colors["DEN"]
    pairs = zip(rgb(bengals[0]["hex"]), rgb(broncos[0]["hex"]), strict=True)
    assert sum((a - b) ** 2 for a, b in pairs) ** 0.5 > 60
    # The Bengals are mostly orange, the Broncos as much navy as orange
    assert bengals[0]["share"] > 2 * bengals[1]["share"]
    assert broncos[1]["share"] >= broncos[0]["share"]
    assert {sum(color["share"] for color in team) for team in (bengals, broncos)} == {100}


def test_colors_start_with_the_one_fans_know() -> None:
    colors = load_colors()
    assert [entry["name"] for entry in colors["KC"]] == ["Red", "Gold", "White"]
    assert [entry["name"] for entry in colors["LA"]] == ["Royal blue", "Yellow", "Midnight blue"]
    table = pd.read_csv(COLORS_PATH)
    for _, rows in table.groupby("team"):
        assert list(rows["order"]) == list(range(1, len(rows) + 1))


@pytest.mark.parametrize(
    ("line", "replacement"),
    [
        ("KC,1,Red,#E31837", "KC,1,Red,#E3183"),
        ("SF,2,Gold,#B3995D\n", ""),
        ("GB,1,Dark green,#203731", "GBP,1,Dark green,#203731"),
    ],
)
def test_a_bad_color_stops_the_run(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, line: str, replacement: str
) -> None:
    text = COLORS_PATH.read_text(encoding="utf-8")
    assert line in text
    broken = tmp_path / "team_colors.csv"
    broken.write_text(text.replace(line, replacement), encoding="utf-8")
    monkeypatch.setattr(teams_module, "COLORS_PATH", broken)
    with pytest.raises(ValueError, match=line[:2]):
        load_colors()


def test_names_and_addresses(teams: pd.DataFrame) -> None:
    assert set(teams.index) == TEAMS
    assert teams["division"].value_counts().to_dict() == {
        f"{conference} {part}": 4
        for conference in ("AFC", "NFC")
        for part in ("East", "North", "South", "West")
    }
    slugs = teams["name"].map(slug)
    assert slugs.is_unique
    assert slugs["KC"] == "kansas-city-chiefs"
    assert slugs["SF"] == "san-francisco-49ers"
