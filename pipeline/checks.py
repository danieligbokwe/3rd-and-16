"""Data checks that must pass before anything is published."""

import duckdb
import pandas as pd

from pipeline.config import CANCELLED_GAMES, ROOT, TEAMS
from pipeline.player_pages import CAREER_STATS
from pipeline.players import BOARDS
from pipeline.season import SeasonState
from pipeline.tables import run_sql

# What past seasons looked like after each week, saved by pipeline/expected_ranges.py
EXPECTED_RANGES = ROOT / "pipeline" / "expected_ranges.csv"
AVERAGES = ("plays_per_game", "epa_per_play", "yards_per_play", "completion_rate", "pressure_rate")
# Some game will be the shortest yet one day, so allow a little less than the record
SHORTEST_GAME_SHARE = 0.9
# The fewest in any quarter since 2018 is 27, kicks and penalties included
FEWEST_PLAYS_IN_A_QUARTER = 20
# Only one pass or run since 2018 has come without expected points
MOST_PLAYS_WITHOUT_EPA = 1
# A few games a season are never charted for pressure (D-018). With this many of a week's games
# blank, the counts are late instead. The lowest share so far is 69%, in week 12 of 2026.
LEAST_SHARE_CHARTED = 0.5
# Share of players or of their games that the roster or the snap counts may lack. Since 2018 it has
# been at most 0.3%, after the first week of a season, so more means that a file is damaged.
MISSING_SHARE = 0.01
# How many of the totals that do not match to print
GAPS_SHOWN = 5
# Splits that are the whole season when put together
WHOLE_SEASONS = (
    ("home", "away"),
    ("first_down", "second_down", "third_fourth_down"),
    ("ahead", "level", "behind"),
    ("first_half", "second_half"),
)
# How few and how many players there can be to compare at one position. After every week since 2018
# there were 25 to 97, so far outside that the source must have lost positions or mixed them up.
GROUP_SIZES = (15, 130)


def find_problems(
    con: duckdb.DuckDBPyConnection, games: pd.DataFrame, state: SeasonState
) -> list[str]:
    """List games that are missing, incomplete or disagree with the schedule, and damaged plays.

    An empty list means there are none.

    Games in unfinished weeks are not checked, since the site does not count them.
    """
    problems = []

    expected = games[
        (games["season"] == state.season)
        & (games["week"] <= state.last_complete_week)
        & ~games["game_id"].isin(CANCELLED_GAMES)
    ]
    found = {row[0] for row in con.sql("select distinct game_id from plays").fetchall()}
    missing = sorted(set(expected["game_id"]) - found)
    if missing:
        problems.append(f"Finished games with no plays: {missing}")

    # The last row of a complete game says so. Every game since 2019 has one; six in 2018 do not.
    ended = con.sql("select distinct game_id from plays where \"desc\" = 'END GAME'").fetchall()
    cut_off = sorted((set(expected["game_id"]) & found) - {row[0] for row in ended})
    if cut_off:
        problems.append(f"Games that stop before the end: {cut_off}")

    finished = expected.loc[
        expected["game_id"].isin(found), ["game_id", "home_score", "away_score"]
    ]
    con.register("finished_games", finished)
    # The running score only ever goes up, so its highest value is the final score
    wrong_scores = con.sql(
        "select game_id from plays join finished_games using (game_id) "
        "group by game_id, home_score, away_score "
        "having max(total_home_score) is distinct from home_score "
        "or max(total_away_score) is distinct from away_score order by game_id"
    ).fetchall()
    if wrong_scores:
        games_found = [row[0] for row in wrong_scores]
        problems.append(f"Final scores that differ from the schedule: {games_found}")

    short_quarters = con.execute(
        "select game_id from plays join finished_games using (game_id) group by game_id "
        "having least(count(*) filter (qtr = 1), count(*) filter (qtr = 2), "
        "count(*) filter (qtr = 3), count(*) filter (qtr = 4)) < $1 order by game_id",
        [FEWEST_PLAYS_IN_A_QUARTER],
    ).fetchall()
    if short_quarters:
        problems.append(
            f"Games with part of a quarter missing: {[row[0] for row in short_quarters]}"
        )

    without_epa = con.sql(
        "select count(*) from plays join finished_games using (game_id) "
        "where play_type in ('pass', 'run') and epa is null"
    ).fetchall()[0][0]
    if without_epa > MOST_PLAYS_WITHOUT_EPA:
        problems.append(f"Passes and runs with no expected points: {without_epa}")

    duplicates = con.sql(
        "select count(*) - count(distinct (game_id, play_id)) from plays"
    ).fetchall()[0][0]
    if duplicates:
        problems.append(f"Duplicate plays: {duplicates}")

    teams = con.sql(
        "select home_team from plays union select away_team from plays "
        "union select posteam from plays where posteam is not null"
    ).fetchall()
    unknown = sorted({row[0] for row in teams} - TEAMS)
    if unknown:
        problems.append(f"Unknown team codes: {unknown}")

    return problems


def find_unusual_numbers(con: duckdb.DuckDBPyConnection) -> list[str]:
    """List half-loaded games, late pressure counts, and averages unlike any past season's.

    An average may pass the lowest or highest past season at the same week by the width of that
    range. Leaving out each season since 2018 in turn, that rule wrongly stopped 2 of 705 checks,
    both in week 18, which only five seasons have had. With no extra room it was 180.

    Args:
        con: Holds `plays`, and `team_games` for the finished weeks only.
    """
    now = run_sql(con, "season_averages").iloc[-1]
    past = pd.read_csv(EXPECTED_RANGES, index_col="through_week")
    # If a season ever runs longer, compare its extra weeks with the last one on record
    past = past.loc[min(now["week"], past.index.max())]
    problems = []

    fewest = SHORTEST_GAME_SHARE * past["fewest_plays_in_a_game"]
    short_games = con.execute(
        "select game_id, count(*) from plays where season_type = 'REG' and week <= $1 "
        "group by game_id having count(*) < $2 order by game_id",
        [int(now["week"]), float(fewest)],
    ).fetchall()
    if short_games:
        found = ", ".join(f"{game} has {plays}" for game, plays in short_games)
        problems.append(f"Games with fewer than {fewest:.0f} plays: {found}")

    late = con.execute(
        "select week from team_games group by week "
        "having avg(pass_charted) < $1 or avg(rush_charted) < $1 order by week",
        [LEAST_SHARE_CHARTED],
    ).fetchall()
    if late:
        problems.append(f"Weeks with most pressure counts missing: {[row[0] for row in late]}")

    for name in AVERAGES:
        low, high = past[f"{name}_low"], past[f"{name}_high"]
        width = high - low
        # Written so that a missing average counts as a problem too
        if not low - width <= now[name] <= high + width:
            problems.append(
                f"{name} is {now[name]:.3f}, outside {low - width:.3f} to {high + width:.3f}"
            )
    return problems


def find_player_problems(con: duckdb.DuckDBPyConnection, through_week: int) -> list[str]:
    """List games without player numbers, repeated or unknown players, and totals that differ.

    A player file is often a day behind the plays, and this is what catches it.

    Args:
        con: Holds `plays` and `roster`, and `team_games` and `player_games` for the finished weeks.
        through_week: The last finished week.
    """
    problems = []

    for name, has_it in [
        ("player stats", "in_box_score"),
        ("snap counts", "snap_share is not null"),
    ]:
        missing = con.sql(
            "select distinct game_id from (select game_id, off as team from team_games except "
            f"select game_id, team from player_games where {has_it}) order by game_id"
        ).fetchall()
        if missing:
            games = [row[0] for row in missing]
            problems.append(f"Finished games with no {name} for one or both teams: {games}")

    repeats = con.sql(
        "select count(*) - count(distinct (player_id, game_id)) from player_games"
    ).fetchall()[0][0]
    if repeats:
        problems.append(f"Players listed twice in a game: {repeats}")

    lines, no_snaps, not_on_roster = con.sql(
        "select count(*), count(*) filter (snap_share is null), "
        "count(*) filter (player_id not in (select gsis_id from roster where gsis_id is not null)) "
        "from player_games where in_box_score"
    ).fetchall()[0]
    for number, what in [
        (no_snaps, "have no snap count"),
        (not_on_roster, "are not on the roster"),
    ]:
        if number > MISSING_SHARE * lines:
            problems.append(f"Player games that {what}: {number:,} of {lines:,}")

    # Totals are sure to differ when players are missing, so say that only when it is news
    gaps = [] if problems else run_sql(con, "box_score_gaps", through_week=through_week).values
    if len(gaps):
        shown = ", ".join(
            f"{game} {team} {stat} {players:g} and {plays:g}"
            for game, team, stat, players, plays in gaps[:GAPS_SHOWN]
        )
        problems.append(f"Totals that differ between players and plays: {len(gaps)}, first {shown}")
    return problems


def find_page_problems(players: dict, pages: dict) -> list[str]:
    """List player pages that miss a part or do not agree with the player's season.

    Args:
        players: The contents of players.json.
        pages: The contents of player_pages.json.
    """
    problems = []
    everyone = [(player, pages["players"][key]) for key, player in players["players"].items()]

    no_facts = sum(page["born"] is None or page["first_season"] is None for _, page in everyone)
    if no_facts > MISSING_SHARE * len(everyone):
        problems.append(f"Players without a birth date or first season: {no_facts}")

    gaps = [gap for player, page in everyone for gap in page_gaps(player, page)]
    if gaps:
        first = ", ".join(gaps[:GAPS_SHOWN])
        problems.append(f"Player pages that differ from the season: {len(gaps)}, first {first}")

    # Every past season is a file of its own, so a damaged one leaves a hole in all careers
    seasons = {
        season["season"]
        for _, page in everyone
        for season in page["career"]["seasons"]
        if BOARDS.keys() & season.keys()
    }
    holes = sorted(set(range(min(seasons), players["season"])) - seasons)
    if holes:
        problems.append(f"Seasons without numbers in any career: {holes}")

    fewest, most = GROUP_SIZES
    sizes = {name: group["size"] for name, group in pages["groups"].items()}
    odd = {name: size for name, size in sizes.items() if not fewest <= size <= most}
    if odd:
        problems.append(f"Positions without {fewest} to {most} players to compare: {odd}")

    percentiles = [
        stat[share]
        for _, page in everyone
        if page["compare"]
        for stat in page["compare"]["stats"]
        for share in ("percentile", "beats", "trails")
    ]
    wrong = sum(value is None or not 0 <= value <= 100 for value in percentiles)
    if wrong:
        problems.append(f"Percentiles that are not from 0 to 100: {wrong}")
    return problems


def page_gaps(player: dict, page: dict) -> list[str]:
    """Numbers on a player's page that are not the same as in players.json."""
    latest = page["career"]["seasons"][0]
    pairs = [
        ("weeks", len(player["weeks"]), player["games"]),
        ("games", latest["games"], player["games"]),
    ]
    for board, season in player["stats"].items():
        splits = {row["key"]: row for row in page["splits"].get(board, [])}
        # The board of someone's position is there without a play too, and then it is all zeros
        nothing = dict.fromkeys(CAREER_STATS[board], 0)
        for stat in CAREER_STATS[board]:
            parts = [latest.get(board, nothing).get(stat)]
            if board != "defense":
                parts += [
                    sum(splits[key][stat] for key in keys if key in splits)
                    for keys in WHOLE_SEASONS
                ]
            pairs += [(f"{board} {stat}", part, season[stat]["value"]) for part in parts]
    return [f"{player['name']} {what} {a} and {b}" for what, a, b in pairs if a != b]
