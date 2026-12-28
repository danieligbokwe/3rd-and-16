"""Write what a player's own page shows beyond the season.

Decisions: D-014 (the site opens on its players), D-026 (everyone who has played has a page).

Reads: the contents of players.json, player_stats, and the tables in PageTables.
"""

import math
from collections.abc import Iterable, Mapping
from dataclasses import dataclass, replace

import pandas as pd

from pipeline.players import (
    BOARDS,
    COUNT,
    EXPECTED_POINTS,
    RATE,
    SPLIT_STATS,
    Stat,
    board_line,
    main_stat,
    qualified,
    rows_by_player,
    text_or_none,
)
from pipeline.rankings import shown
from pipeline.tables import PageTables


@dataclass(frozen=True)
class Group:
    """Players at one position, who are compared with each other."""

    # In the order of the page
    stats: Mapping[str, Stat]
    # The leaderboard whose minimum it takes to be compared. Without one, it takes MIN_SNAP_SHARE
    board: str | None = None


RATE_FEWER_IS_BETTER = replace(RATE, more_is_better=False)

RECEIVING = {
    "epa_per_target": EXPECTED_POINTS,
    "receiving_yards_per_game": RATE,
    "catch_rate": RATE,
    "yards_per_catch": RATE,
    "yac_per_catch": RATE,
    "target_share": RATE,
}
DEFENDING = {
    "tackles": COUNT,
    "tackles_for_loss": COUNT,
    "sacks": BOARDS["defense"].stats["sacks"],
    "qb_hits": COUNT,
    "passes_defended": COUNT,
    "interceptions": COUNT,
    "forced_fumbles": COUNT,
}
# Who belongs to each group is defined in player_comparison.sql, and so is every stat
GROUPS = {
    "QB": Group(
        {
            "epa_per_play": EXPECTED_POINTS,
            "completion_rate": RATE,
            "cpoe": RATE,
            "yards_per_attempt": RATE,
            "touchdown_rate": RATE,
            "interception_rate": RATE_FEWER_IS_BETTER,
            "sack_rate": RATE_FEWER_IS_BETTER,
        },
        board="passing",
    ),
    "RB": Group(
        {
            "epa_per_carry": EXPECTED_POINTS,
            "yards_per_carry": RATE,
            "rushing_yards_per_game": RATE,
            "first_down_rate": RATE,
            "ten_yard_run_rate": RATE,
            "receiving_yards_per_game": RATE,
        },
        board="rushing",
    ),
    "WR": Group(RECEIVING, board="receiving"),
    "TE": Group(RECEIVING, board="receiving"),
    "EDGE": Group(DEFENDING),
    "DL": Group(DEFENDING),
    "LB": Group(DEFENDING),
    "CB": Group(DEFENDING),
    "S": Group(DEFENDING),
}
# Percent of the team's defensive snaps this season. The league has no minimum for defenders, so
# this is our own: with less than half, low totals say more about playing time than about play.
MIN_SNAP_SHARE = 50

# Every split and place on the field, in the order of the page
SPLITS = (
    "home",
    "away",
    "first_down",
    "second_down",
    "third_fourth_down",
    "ahead",
    "level",
    "behind",
    "first_half",
    "second_half",
    "red_zone",
)
THROWS = [
    {"depth": depth, "side": side}
    for depth in ("behind", "short", "medium", "deep")
    for side in ("left", "middle", "right")
]
RUNS = [
    {"lane": lane}
    for lane in (
        "left_end",
        "left_tackle",
        "left_guard",
        "middle",
        "right_guard",
        "right_tackle",
        "right_end",
    )
]
PLACES = {"passing": THROWS, "receiving": THROWS, "rushing": RUNS}

THROW_STATS = (
    "plays",
    "share",
    "completions",
    "yards",
    "touchdowns",
    "interceptions",
    "epa",
)
RUN_STATS = ("plays", "share", "yards", "touchdowns", "yards_per_carry", "epa")
ZONE_STATS = {"passing": THROW_STATS, "receiving": THROW_STATS, "rushing": RUN_STATS}
LEAGUE_STATS = {
    "passing": ("share", "epa", "completion_rate"),
    "receiving": ("share", "epa", "completion_rate"),
    "rushing": ("share", "yards_per_carry", "epa"),
}
ZONE_DECIMALS = {"share": 1, "completion_rate": 1, "yards_per_carry": 1, "epa": 2}
# A place nobody threw or ran to. Averages have no value there
EMPTY_ZONE = {
    "plays": 0,
    "share": 0,
    "completions": 0,
    "completion_rate": None,
    "yards": 0,
    "yards_per_carry": None,
    "touchdowns": 0,
    "interceptions": 0,
    "epa": None,
}

# Expected points are left out of careers, see player_seasons.sql
CAREER_STATS = {
    board: [stat for stat in stats if not stat.startswith("epa")]
    for board, stats in SPLIT_STATS.items()
}


def player_pages(players: Mapping, stats: pd.DataFrame, tables: PageTables) -> dict:
    """The contents of player_pages.json.

    Args:
        players: The contents of players.json. Everyone in it gets a page.
        stats: player_stats, from the same weeks.
        tables: The other tables for the pages, from the same weeks.
    """
    listed = players["players"]
    stats = stats.set_index("player_id")
    groups, places, short = compare(stats, tables.comparison.set_index("player_id"))
    facts = stats.loc[list(listed)].to_dict("index")
    splits, zones, penalties, seasons = (
        rows_by_player(table[table["player_id"].isin(listed)])
        for table in (tables.splits, tables.zones, tables.penalties, tables.seasons)
    )
    league = tables.zones[tables.zones["player_id"].isna()].to_dict("records")
    # The boards on which someone has plays to put on a field and to split. A receiver without a
    # target yet has none
    played_on = {
        player: [
            board
            for board in PLACES
            if board in entry["stats"] and any(row["board"] == board for row in splits[player])
        ]
        for player, entry in listed.items()
    }
    return {
        "season": players["season"],
        "through_week": players["through_week"],
        "groups": groups,
        "league": {board: zone_rows(league, board, LEAGUE_STATS[board]) for board in PLACES},
        "players": {
            player: {
                "born": text_or_none(facts[player]["birth_date"]),
                "draft": draft(facts[player]),
                "first_season": shown(facts[player]["first_season"]),
                "compare": places.get(player),
                "not_compared": short.get(player),
                "zones": {
                    board: zone_rows(zones[player], board, ZONE_STATS[board])
                    for board in played_on[player]
                },
                "splits": {board: split_rows(splits[player], board) for board in played_on[player]},
                "penalties": penalty_list(penalties[player]),
                "career": career(seasons[player]),
            }
            for player in listed
        },
    }


def compare(
    stats: pd.DataFrame, comparison: pd.DataFrame
) -> tuple[dict, dict[str, dict], dict[str, dict]]:
    """Every group, where each player who reaches its minimum stands, and what the others lack.

    Args:
        stats: player_stats, indexed by player_id.
        comparison: player_comparison, indexed by player_id.
    """
    groups, places, short = {}, {}, {}
    for name, group in GROUPS.items():
        everyone = comparison[comparison["comparison_group"] == name]
        if group.board:
            stat, per_game = BOARDS[group.board].minimum
            minimum = {"stat": stat, "per_team_game": per_game}
            seasons = stats.loc[everyone.index]
            reaches = qualified(seasons, group.board)
            # A running back who never got the ball has a true zero
            has = seasons[f"{group.board}_{stat}"].fillna(0)
            needs = (per_game * seasons["team_games"]).map(math.ceil)
        else:
            minimum = {"stat": "snap_share", "at_least": MIN_SNAP_SHARE}
            reaches = everyone["snap_share"] >= MIN_SNAP_SHARE
            # Rounded down, so that nobody just below the minimum seems to have reached it
            has = (10 * everyone["snap_share"]).round(6) // 1 / 10
            needs = pd.Series(MIN_SNAP_SHARE, everyone.index)
        short |= {
            player: {
                "group": name,
                "stat": minimum["stat"],
                "has": shown(has[player], 0 if group.board else 1),
                "needs": int(needs[player]),
            }
            for player in everyone.index[~reaches]
        }
        members = everyone[reaches]
        groups[name] = {"size": len(members), "minimum": minimum}

        shares = {
            stat: {
                "percentile": percentiles(members[stat], how.more_is_better),
                "beats": shares_beaten(members[stat], how.more_is_better),
                "trails": shares_beaten(members[stat], not how.more_is_better),
            }
            for stat, how in group.stats.items()
        }
        for player, row in members.to_dict("index").items():
            places[player] = {
                "group": name,
                "stats": [
                    {
                        "stat": stat,
                        "value": shown(row[stat], how.decimals),
                        **{kind: shown(share[player]) for kind, share in shares[stat].items()},
                    }
                    for stat, how in group.stats.items()
                ],
            }
    return groups, places, short


def percentiles(values: pd.Series, more_is_better: bool = True) -> pd.Series:
    """What share of the others each number beats, out of 100. A level one is half a win.

    100 is the best, also where less is better.
    """
    # Rounded for the same reason as in rank_with_ties
    places = values.round(9).rank(ascending=more_is_better, method="average")
    return 100 * (places - 1) / (values.count() - 1)


def shares_beaten(values: pd.Series, more_is_better: bool = True) -> pd.Series:
    """What share of the others each number really beats, out of 100. A level one is not beaten."""
    places = values.round(9).rank(ascending=more_is_better, method="min")
    return 100 * (places - 1) / (values.count() - 1)


def draft(facts: Mapping) -> dict | None:
    """When a player was drafted, or None if no team did. pick counts from the first round."""
    if pd.isna(facts["draft_year"]):
        return None
    return {
        "year": int(facts["draft_year"]),
        "round": int(facts["draft_round"]),
        "pick": int(facts["draft_pick"]),
        "team": facts["draft_team"],
    }


def zone_rows(rows: Iterable[Mapping], board: str, stats: Iterable[str]) -> list[dict]:
    """Every place on the field for one board, also those with no plays."""
    places = PLACES[board]
    found = {tuple(row[part] for part in places[0]): row for row in rows if row["board"] == board}
    return [
        place
        | {
            stat: shown(
                found.get(tuple(place.values()), EMPTY_ZONE)[stat], ZONE_DECIMALS.get(stat, 0)
            )
            for stat in stats
        }
        for place in places
    ]


def split_rows(rows: Iterable[Mapping], board: str) -> list[dict]:
    """A player's splits on one board. One without any plays is left out."""
    found = {row["split"]: row for row in rows if row["board"] == board}
    return [
        {"key": key}
        | board_line(found[key], board, SPLIT_STATS[board])
        # Kneel-downs are carries, but the average is not about them
        | ({"runs": int(found[key]["rushing_runs"])} if board == "rushing" else {})
        for key in SPLITS
        if key in found
    ]


def penalty_list(rows: list[Mapping]) -> dict:
    """A player's penalties, the most frequent type first."""
    types = [
        {"type": row["type"], "count": int(row["penalties"]), "yards": int(row["yards"])}
        for row in rows
    ]
    return {
        "count": sum(row["count"] for row in types),
        "yards": sum(row["yards"] for row in types),
        "types": types,
    }


def career(rows: list[Mapping]) -> dict:
    """Every season of a player, the latest first, and all of them together."""
    seasons = [
        {"season": int(row["season"]), "team": row["team"], "games": int(row["games"])}
        | {
            board: board_line(row, board, stats)
            for board, stats in CAREER_STATS.items()
            if pd.notna(row[f"{board}_{main_stat(board)}"])
        }
        for row in rows
    ]
    total = {"seasons": len(seasons), "games": sum(season["games"] for season in seasons)}
    for board, stats in CAREER_STATS.items():
        lines = [season[board] for season in seasons if board in season]
        if lines:
            total[board] = {stat: total_or_none(line[stat] for line in lines) for stat in stats}
    return {"seasons": seasons, "total": total}


def career_in_short(total: Mapping) -> dict:
    """A career in three numbers, by which the search puts equal matches in order (D-027).

    Args:
        total: All seasons together, from career. Boards that someone never played on are missing.
    """

    def add_up(boards: Iterable[str], stats: Iterable[str]) -> float:
        return sum(total[board][stat] or 0 for board in boards if board in total for stat in stats)

    return {
        "games": total["games"],
        "yards": add_up(("passing", "rushing", "receiving"), ["yards"]),
        "sacks_and_interceptions": add_up(["defense"], ("sacks", "interceptions")),
    }


def total_or_none(values: Iterable[float | None]) -> float | None:
    """The sum, or None when a part of it is unknown and the sum would be too low."""
    values = list(values)
    return None if None in values else sum(values)
