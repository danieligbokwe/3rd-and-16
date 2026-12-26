"""Team names, divisions and colors.

Decisions: D-011 (every team appears in all of its main colors), D-016 (Bengals and Broncos).

Reads: nflverse's team list, and pipeline/team_colors.csv for the colors.

team_colors.csv is kept by hand because nflverse's list has gaps, near-duplicates and a few
out-of-date codes. Every color in it was checked on 2026-12-25 against the team's Wikipedia page,
which lists the same code for that team. For 28 teams the league's own logo file also has at least
one of the codes. The other four rest on Wikipedia alone: the Panthers' file has a slightly
different blue and silver, and the Jets, Eagles and Seahawks files lack the main color's code.

Two oranges are not the listed code, on purpose (D-016). Color guides give the Bengals and the
Broncos the same one, Pantone 1655 C, but they do not look alike on TV. So the Bengals' orange
is brighter here and the Broncos' is softer, and SHARES says how much of each color they wear.

Each team has 2 to 4 colors, the one fans know best first. Extra shades that a team lists but is
not known for are left out, such as the Lions' black.
"""

import re

import pandas as pd

from pipeline.config import RAW_DIR, RELEASES_URL, ROOT, TEAMS
from pipeline.download import download

COLORS_PATH = ROOT / "pipeline" / "team_colors.csv"

# Percent of a team's look that each color takes, in the order of its colors. Only for the two
# teams that even bands made look alike (D-016)
SHARES = {"CIN": (60, 25, 15), "DEN": (40, 45, 15)}


def load_teams() -> pd.DataFrame:
    """Download names, conferences and divisions: one row per current team, indexed by code."""
    file = "teams_colors_logos.csv"
    path = download(f"{RELEASES_URL}/teams/{file}", RAW_DIR / file)
    teams = pd.read_csv(path, index_col="team_abbr")[
        ["team_name", "team_nick", "team_conf", "team_division"]
    ].set_axis(["name", "nickname", "conference", "division"], axis=1)
    # The list also has old codes, such as STL for the Rams
    return teams.loc[sorted(TEAMS)]


def slug(name: str) -> str:
    """A team's name as used in its web address: Green Bay Packers is green-bay-packers."""
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")


def load_colors() -> dict[str, list[dict[str, str]]]:
    """Each team's main colors as {"name", "hex"}, most recognizable first.

    The colors of a team in SHARES also have a "share".

    Raises:
        ValueError: A team is missing or unknown, or does not have 2 to 4 valid colors.
    """
    table = pd.read_csv(COLORS_PATH).sort_values(["team", "order"])
    colors = {
        team: rows[["name", "hex"]].to_dict("records") for team, rows in table.groupby("team")
    }
    wrong = set(colors) ^ TEAMS
    for team, entries in colors.items():
        valid = all(re.fullmatch("#[0-9A-F]{6}", str(entry["hex"])) for entry in entries)
        if not valid or not 2 <= len(entries) <= 4:
            wrong.add(team)
    if wrong:
        raise ValueError(f"Fix pipeline/team_colors.csv for {sorted(wrong)}")
    for team, shares in SHARES.items():
        for color, share in zip(colors[team], shares, strict=True):
            color["share"] = share
    return colors
