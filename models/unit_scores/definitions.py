"""What each unit score is made of. The method is in docs/UNIT_SCORES.md (D-007)."""

from dataclasses import dataclass
from typing import Literal

Side = Literal["off", "def"]

# Each measure is a rate: the first column of team_games divided by the second.
# stuff = run for no gain or a loss; clean = passer not sacked or hit;
# epa = expected points added; cpoe = completion rate over expected (both from nflverse)
MEASURES = {
    "pressure": ("pressures", "dropbacks"),
    "sack": ("sacks", "dropbacks"),
    "hit": ("hits", "dropbacks"),
    "stuff": ("stuffs", "carries"),
    "line_yards": ("line_yards", "carries"),
    "before_contact": ("yards_before_contact", "pfr_carries"),
    "clean_epa": ("clean_epa", "clean_dropbacks"),
    "cpoe": ("cpoe_sum", "cpoe_n"),
    "explosive_pass": ("explosive", "clean_dropbacks"),
    "epa": ("epa_sum", "plays"),
    "rush_success": ("rush_success", "carries"),
}

# Measures people record by watching the game, and the team_games column that says if anyone did.
# A game nobody charted is blank in these and still counts in the others (D-018).
CHARTED = {"pressure": "pass_charted", "hit": "pass_charted", "before_contact": "rush_charted"}

PASS_PRESSURE = ("pressure", "sack", "hit")
RUN_BLOCKING = ("line_yards", "stuff", "before_contact")
PASS_COVERAGE = ("clean_epa", "cpoe", "explosive_pass")


@dataclass(frozen=True)
class Unit:
    """One part of a team, and how to grade it."""

    side: Side
    inputs: tuple[str, ...]
    # The measure the score learns to predict in later weeks
    target: str
    # +1 when a high target is good for this unit, -1 when it is bad
    good: int


UNITS = {
    "pass_block": Unit("off", PASS_PRESSURE, "pressure", good=-1),
    "run_block": Unit("off", RUN_BLOCKING, "rush_success", good=1),
    "pass_rush": Unit("def", PASS_PRESSURE, "pressure", good=1),
    "run_front": Unit("def", RUN_BLOCKING, "rush_success", good=-1),
    "secondary": Unit("def", PASS_COVERAGE, "clean_epa", good=-1),
    "defense": Unit("def", PASS_PRESSURE + RUN_BLOCKING + PASS_COVERAGE, "epa", good=-1),
}

# Scores made from two others, in equal halves (D-007)
COMBINED = {
    "offensive_line": ("pass_block", "run_block"),
    "defensive_front": ("pass_rush", "run_front"),
}
