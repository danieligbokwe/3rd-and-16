"""Rank every player, for the front page, the full lists and the player pages.

Decisions: D-014 (the front page shows who leads in passing, rushing, receiving and defense),
D-026 (everyone who has played on offense or defense has a page).

Reads: player_stats, player_games and team_results for the finished weeks. Every stat here is a
column in the first two, named after its board and defined in the header of its SQL file.
"""

import math
import unicodedata
from collections import defaultdict
from collections.abc import Iterable, Mapping
from dataclasses import dataclass

import pandas as pd

from pipeline.rankings import rank_with_ties, shown
from pipeline.teams import slug


@dataclass(frozen=True)
class Stat:
    """How the site shows and ranks one stat."""

    decimals: int = 0
    more_is_better: bool = True
    # Ranked only among players who reach the board's minimum, since a few plays prove little
    needs_minimum: bool = False


@dataclass(frozen=True)
class Board:
    """One leaderboard."""

    # In the order of the columns. The main one is first and puts the players in order
    stats: dict[str, Stat]
    # What it takes to qualify: a stat, and how much of it per game the player's team has played
    minimum: tuple[str, float] | None = None


COUNT = Stat()
RATE = Stat(1, needs_minimum=True)
EXPECTED_POINTS = Stat(2, needs_minimum=True)
FEWER_IS_BETTER = Stat(more_is_better=False, needs_minimum=True)
# Blank for someone without a play, who has a true zero in everything else
AVERAGES = (RATE, EXPECTED_POINTS)

# The minimums are the league's own for a rate title. It has none for defense.
BOARDS = {
    "passing": Board(
        {
            "yards": COUNT,
            "touchdowns": COUNT,
            "interceptions": FEWER_IS_BETTER,
            "completions": COUNT,
            "attempts": COUNT,
            "completion_rate": RATE,
            "yards_per_attempt": RATE,
            "epa_per_play": EXPECTED_POINTS,
            "cpoe": RATE,
            "sacks_taken": FEWER_IS_BETTER,
        },
        minimum=("attempts", 14),
    ),
    "rushing": Board(
        {
            "yards": COUNT,
            "touchdowns": COUNT,
            "carries": COUNT,
            "yards_per_carry": RATE,
            "epa_per_carry": EXPECTED_POINTS,
            "runs_of_20": COUNT,
            "first_downs": COUNT,
        },
        minimum=("carries", 6.25),
    ),
    "receiving": Board(
        {
            "yards": COUNT,
            "catches": COUNT,
            "touchdowns": COUNT,
            "targets": COUNT,
            "yards_per_catch": RATE,
            "yards_after_catch": COUNT,
            "catches_of_20": COUNT,
            "epa_per_target": EXPECTED_POINTS,
        },
        minimum=("catches", 1.875),
    ),
    "defense": Board(
        {
            "sacks": Stat(1),  # Two players can share one
            "interceptions": COUNT,
            "tackles": COUNT,
            "tackles_for_loss": COUNT,
            "qb_hits": COUNT,
            "passes_defended": COUNT,
            "forced_fumbles": COUNT,
        }
    ),
}
# So the defense list takes everyone who is this high in the league in any of its stats
DEFENSE_PLACES = 25

# What someone at each position is there to do. Defenders always have a board of their own
FIRST_BOARD = {
    "QB": "passing",
    "RB": "rushing",
    "HB": "rushing",
    "FB": "rushing",
    "WR": "receiving",
    "TE": "receiving",
}

# The lists on the front page, and how long they are
LEADERS = {
    "passing": ("yards", "touchdowns", "epa_per_play"),
    "rushing": ("yards", "touchdowns", "epa_per_carry"),
    "receiving": ("yards", "touchdowns", "epa_per_target"),
    "defense": ("sacks", "interceptions", "tackles"),
}
LEADERS_SHOWN = 5
WEEK_BEST_SHOWN = 3

# What a line for one split of the season says. One for a season of a career has the same, without
# expected points
SPLIT_STATS = {
    "passing": (
        "completions",
        "attempts",
        "yards",
        "touchdowns",
        "interceptions",
        "epa_per_play",
        "sacks_taken",
    ),
    "rushing": ("carries", "yards", "touchdowns", "epa_per_carry"),
    "receiving": ("targets", "catches", "yards", "touchdowns", "epa_per_target"),
    "defense": (
        "tackles",
        "sacks",
        "interceptions",
        "passes_defended",
        "tackles_for_loss",
        "qb_hits",
        "forced_fumbles",
    ),
}
# A line for one game also has the rest of the board, so every number of the season has its weeks.
# Only what the site divides by itself is left out, such as yards per carry.
GAME_STATS = {
    "passing": (*SPLIT_STATS["passing"], "cpoe"),
    "rushing": (*SPLIT_STATS["rushing"], "first_downs", "runs_of_20"),
    "receiving": (*SPLIT_STATS["receiving"], "yards_after_catch", "catches_of_20"),
    "defense": SPLIT_STATS["defense"],
}


def all_players(
    stats: pd.DataFrame, games: pd.DataFrame, results: pd.DataFrame, season: int, through_week: int
) -> dict:
    """The contents of players.json.

    Args:
        stats: player_stats.
        games: player_games for the same weeks.
        results: team_results for the same season.
        season: The season they are all from.
        through_week: The last finished week.
    """
    stats = stats.set_index("player_id")
    ranks = {board: board_ranks(stats, board, qualified(stats, board)) for board in BOARDS}
    lines = {board: season_lines(stats, board, ranks[board]) for board in BOARDS}
    boards = [
        {
            "key": board,
            "minimum": minimum_so_far(stats, board),
            "stats": list(BOARDS[board].stats),
            "players": best_first(ranks[board][listed(stats, board, ranks[board])], stats["name"]),
        }
        for board in BOARDS
    ]
    leaders = [
        leader_list(board, stat, ranks[board], lines[board], stats["name"])
        for board, names in LEADERS.items()
        for stat in names
    ]
    best = week_best(games[games["week"] == through_week].set_index("player_id"))

    on_a_list = {player for board in boards for player in board["players"]} | named(leaders)
    with_page = on_a_list | named(best) | set(stats.index[stats["has_page"]])
    games_of = games_by_player(games[games["player_id"].isin(with_page)], results)
    return {
        "season": season,
        "through_week": through_week,
        "boards": boards,
        "leaders": leaders,
        "week_best": best,
        "players": {
            player: player_entry(
                player,
                stats.loc[player],
                season_boards(
                    {board: lines[board][player] for board in BOARDS if player in lines[board]},
                    stats.loc[player, "position"],
                    on_a_list=player in on_a_list,
                ),
                games_of[player],
            )
            for player in sorted(with_page)
        },
    }


def named(groups: list[dict]) -> set[str]:
    """Everyone on short lists such as the leaders, with those who are level with the last place."""
    return {
        player
        for group in groups
        for player in (*(row["id"] for row in group["players"]), *group["level"])
    }


def games_by_player(games: pd.DataFrame, results: pd.DataFrame) -> dict[str, list[dict]]:
    """Each player's rows of player_games in order, with the opponent and the score."""
    scores = results[["game_id", "team", "opponent", "home", "points", "opponent_points"]]
    games = games.merge(scores, how="left", on=["game_id", "team"], validate="many_to_one")
    return rows_by_player(games.sort_values("week"))


def rows_by_player(table: pd.DataFrame) -> dict[str, list[dict]]:
    """The rows of a table by player_id, in the table's order. Players without any have none."""
    by_player = defaultdict(list)
    for row in table.to_dict("records"):
        by_player[row["player_id"]].append(row)
    return by_player


def main_stat(board: str) -> str:
    """The stat a board is ordered by."""
    return next(iter(BOARDS[board].stats))


def has_board(table: pd.DataFrame, board: str) -> pd.Series:
    """Which rows of a player table have numbers on a board."""
    return table[f"{board}_{main_stat(board)}"].notna()


def qualified(stats: pd.DataFrame, board: str) -> pd.Series:
    """Who reaches a board's minimum, or everyone on it where there is none."""
    if BOARDS[board].minimum is None:
        return has_board(stats, board)
    stat, per_game = BOARDS[board].minimum
    return stats[f"{board}_{stat}"] >= per_game * stats["team_games"]


def minimum_so_far(stats: pd.DataFrame, board: str) -> dict | None:
    """A board's minimum, and what it comes to for the teams that have played the most games."""
    if BOARDS[board].minimum is None:
        return None
    stat, per_game = BOARDS[board].minimum
    now = math.ceil(per_game * stats["team_games"].max())
    return {"stat": stat, "per_team_game": per_game, "now": now}


def board_ranks(table: pd.DataFrame, board: str, qualifies: pd.Series) -> pd.DataFrame:
    """Everyone's place on each stat of a board that the table has. Blank where not ranked."""
    ranks = {}
    for name, stat in BOARDS[board].stats.items():
        if f"{board}_{name}" in table:
            values = table[f"{board}_{name}"]
            pool = values.where(qualifies) if stat.needs_minimum else values
            ranks[name] = rank_with_ties(pool, stat.more_is_better)
    return pd.DataFrame(ranks)


def best_first(ranks: pd.DataFrame, names: pd.Series, stat: str | None = None) -> list[str]:
    """Everyone ranked on a stat, best first. Left out, it is the main stat.

    Level players go by the board's stats in order, the main one first, and then by name.
    """
    stat = stat or ranks.columns[0]
    ranked = ranks[ranks[stat].notna()].assign(name=names)
    return ranked.sort_values([stat, *ranks.columns, "name"]).index.tolist()


def listed(stats: pd.DataFrame, board: str, ranks: pd.DataFrame) -> pd.Series:
    """Who is on a board's full list."""
    if BOARDS[board].minimum is not None:
        return qualified(stats, board)
    counts = stats[[f"{board}_{stat}" for stat in ranks]].set_axis(ranks.columns, axis=1)
    # Early in a season so many players are level at zero that zero can be a high place too
    return ((ranks <= DEFENSE_PLACES) & (counts > 0)).any(axis=1)


def leader_list(
    board: str, stat: str, ranks: pd.DataFrame, lines: dict[str, dict], names: pd.Series
) -> dict:
    """The best few players of the season at one stat."""
    first, level = first_few(best_first(ranks, names, stat), ranks[stat], LEADERS_SHOWN)
    return {
        "board": board,
        "stat": stat,
        "players": [{"id": player, **lines[player][stat]} for player in first],
        "level": level,
    }


def first_few(players: list[str], places: pd.Series, number: int) -> tuple[list[str], list[str]]:
    """The top of a list, and everyone who is level with its last player but does not fit."""
    first, others = players[:number], players[number:]
    return first, [player for player in others if places[player] == places[first[-1]]]


def season_lines(stats: pd.DataFrame, board: str, ranks: pd.DataFrame) -> dict[str, dict]:
    """The season of every player on a board: each stat with their place in the league."""
    qualifies = qualified(stats, board)
    places = ranks.to_dict("index")
    return {
        player: {
            "qualified": bool(qualifies[player]) if BOARDS[board].minimum else None,
            **{
                stat: {"value": value, "rank": shown(places[player][stat])}
                for stat, value in board_line(row, board, BOARDS[board].stats).items()
            },
        }
        for player, row in stats[has_board(stats, board)].to_dict("index").items()
    }


def season_boards(lines: dict[str, dict], position: str, on_a_list: bool) -> dict[str, dict]:
    """A player's season on the boards that apply, the one for their position always among them.

    Args:
        lines: Their line from season_lines on every board that has one.
        position: Their position. One that is not known goes with the receivers, since someone who
            is neither a lineman nor a defender can at least catch a pass.
        on_a_list: Whether they are on a full list or among the leaders. Others get no places in the
            league: a place means little next to three carries, and no list shows it (D-026).
    """
    first = FIRST_BOARD.get(position) or (None if lines else "receiving")
    found = {first: nothing_on(first)} | lines if first else lines
    if not on_a_list:
        found = {board: without_places(line) for board, line in found.items()}
    return {board: found[board] for board in BOARDS if board in found}


def nothing_on(board: str) -> dict:
    """The season of someone who has played but has nothing on a board yet, such as no targets."""
    return {"qualified": False} | {
        name: {"value": None if stat in AVERAGES else 0, "rank": None}
        for name, stat in BOARDS[board].stats.items()
    }


def without_places(line: dict) -> dict:
    """The same numbers without the player's places in the league."""
    numbers = {stat: number for stat, number in line.items() if stat != "qualified"}
    return {"qualified": False} | {
        stat: {"value": number["value"], "rank": None} for stat, number in numbers.items()
    }


def board_line(row: Mapping, board: str, stats: Iterable[str]) -> dict:
    """The numbers on one board from a row of any player table, as the site shows them."""
    return {
        stat: shown(row[f"{board}_{stat}"], BOARDS[board].stats[stat].decimals) for stat in stats
    }


def week_best(week: pd.DataFrame) -> list[dict]:
    """The best games of one week, by the main stat of each board.

    Args:
        week: player_games for that week, indexed by player_id.
    """
    best = []
    for board in BOARDS:
        stat = main_stat(board)
        ranks = board_ranks(week, board, has_board(week, board))
        first, level = first_few(best_first(ranks, week["name"]), ranks[stat], WEEK_BEST_SHOWN)
        lines = {player: board_line(week.loc[player], board, [stat]) for player in first}
        entries = [{"id": player, "value": line[stat]} for player, line in lines.items()]
        best.append({"board": board, "stat": stat, "players": entries, "level": level})
    return best


def player_entry(player_id: str, facts: Mapping, seasons: dict, games: list[dict]) -> dict:
    """What the site says about one player.

    Args:
        player_id: The league's id.
        facts: Their row of player_stats.
        seasons: Their season lines, by board.
        games: Their games, from games_by_player.
    """
    return {
        "slug": player_slug(facts["name"], player_id),
        "name": facts["name"],
        "team": facts["team"],
        "number": shown(facts["number"]),
        "position": facts["position"],
        "height": text_or_none(facts["height"]),
        "weight": shown(facts["weight"]),
        "age": shown(facts["age"]),
        "college": text_or_none(facts["college"]),
        "years": shown(facts["years"]),
        "games": int(facts["games"]),
        "stats": seasons,
        "weeks": [
            {
                "week": game["week"],
                "team": game["team"],
                "opponent": game["opponent"],
                "home": game["home"],
                "points": int(game["points"]),
                "opponent_points": int(game["opponent_points"]),
                "snap_share": shown(game["snap_share"]),
                **{
                    board: board_line(game, board, GAME_STATS[board])
                    for board in seasons
                    if pd.notna(game[f"{board}_{main_stat(board)}"])
                },
            }
            for game in games
        ],
    }


def text_or_none(value: str | float) -> str | None:
    """Text as it is, or None when it is missing."""
    return None if pd.isna(value) else value


def player_slug(name: str, player_id: str) -> str:
    """A player's web address: Ja'Marr Chase, 00-0036900, is jamarr-chase-36900.

    The number is the league's own, so players with the same name still have different addresses.
    """
    plain = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode()
    plain = plain.replace("'", "").replace(".", "")
    return f"{slug(plain)}-{int(player_id.removeprefix('00-'))}"
