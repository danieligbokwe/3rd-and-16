-- plays: every play of one season, trimmed to the columns the site uses.
-- Grain: one row per play (game_id + play_id).
-- Reads: nflverse play-by-play. Variable: pbp_path.
-- Model estimates (epa, wp, wpa, success, cp, cpoe, xpass, pass_oe, xyac_epa) come from nflverse.
select
    -- Game and situation
    game_id, play_id::int as play_id, season, week, season_type, game_date,
    home_team, away_team, posteam, defteam,
    qtr::int as qtr, down::int as down, ydstogo::int as ydstogo, goal_to_go,
    yardline_100, half_seconds_remaining, game_seconds_remaining,
    score_differential, posteam_score, defteam_score, total_home_score, total_away_score,
    posteam_timeouts_remaining, defteam_timeouts_remaining,
    roof, surface, temp, wind, spread_line, total_line,

    -- What happened
    "desc", play_type, yards_gained, epa, success, wp, wpa, first_down, touchdown, td_team,
    penalty, penalty_team, penalty_player_id, penalty_type, penalty_yards,
    interception, fumble, fumble_lost,
    -- Who fumbled and who recovered, for the first two fumbles on a play
    fumbled_1_team, fumble_recovery_1_team, fumbled_2_team, fumble_recovery_2_team,
    third_down_converted, third_down_failed, two_point_attempt,

    -- Passing
    qb_dropback, qb_scramble, qb_kneel, qb_spike, pass_attempt, complete_pass,
    sack, qb_hit, pass_length, pass_location, air_yards, yards_after_catch,
    cp, cpoe, xpass, pass_oe, xyac_epa, passing_yards, pass_touchdown,

    -- Rushing
    rush_attempt, run_location, run_gap, tackled_for_loss, rushing_yards, rush_touchdown,
    shotgun, no_huddle,

    -- Players. id and name are the passer on dropbacks, scrambles included.
    id, name, passer_player_id, passer_player_name,
    receiver_player_id, receiver_player_name, receiving_yards,
    rusher_player_id, rusher_player_name,
    -- Who had the ball last on a play with a lateral, and the yards that count for them
    lateral_receiver_player_id, lateral_receiving_yards,
    lateral_rusher_player_id, lateral_rushing_yards,

    -- Drives and kicking
    fixed_drive::int as drive, fixed_drive_result as drive_result,
    field_goal_result, kick_distance
from read_parquet(getvariable('pbp_path'))
-- Sorted so that a filter on game or week reads only part of the file
order by week, game_id, play_id
