-- player_plays: every throw, run and target, from the side of the player it counts for.
-- Grain: one row per player, board and play (player_id + board + game_id + play_id), regular season
--   up to through_week. A throw to a receiver is two rows: the passer's and the receiver's. Someone
--   who gets the ball back on the same play, about once a season, has a second row for it.
-- Reads: plays. Variable: through_week.
--
-- board is passing, rushing or receiving, as on the site's leaderboards. Columns are named after
-- their board and blank on the others:
--   passing: throws, spikes and sacks. Scrambles have no passer and are carries.
--   rushing: every carry, scrambles and kneels included.
--   receiving: throws to a player, caught or not.
-- Added up, the counts match official box scores. Two rules make that so:
--   Two-point tries are not in official totals but do have expected points, so only epa is filled.
--     Spikes and kneel-downs are the reverse: an attempt or a carry without expected points, as in
--     qb_leaderboard.sql and team_games.sql.
--     passing_cpoe is the nflverse model's, and blank on sacks, tries, spikes and throws at no named receiver.
--   Yards after a lateral, and a touchdown, count for the player who took the ball. That is no
--     carry, target or catch. player_splits.sql deals with balls lateraled more than once.
-- depth, side and lane say where the play went. Spikes have none, nor do runs after a fumbled snap.
with regular as (
    select game_id, play_id, week, down, qtr, yardline_100, score_differential,
           posteam = home_team as home,
           two_point_attempt = 0 as official,
           case when air_yards < 0 then 'behind'
                when air_yards < 10 then 'short'
                when air_yards < 20 then 'medium'
                when air_yards >= 20 then 'deep' end as depth,
           pass_location as side,
           if(run_location = 'middle', 'middle', run_location || '_' || run_gap) as lane,
           * exclude (game_id, play_id, week, down, qtr, yardline_100, score_differential)
    from plays
    where season_type = 'REG' and week <= getvariable('through_week')
),
passing as (
    select passer_player_id as player_id, 'passing' as board,
           game_id, play_id, week, home, down, qtr, yardline_100, score_differential, depth, side,
           if(official, pass_attempt - sack, null) as passing_attempts,
           if(official, complete_pass, null) as passing_completions,
           if(official, coalesce(passing_yards, 0), null) as passing_yards,
           if(official, pass_touchdown, null) as passing_touchdowns,
           if(official, interception, null) as passing_interceptions,
           if(official, sack, null) as passing_sacks_taken,
           if(qb_spike = 0, epa, null) as passing_epa,
           cpoe as passing_cpoe
    from regular
    where passer_player_id is not null
),
rushing as (
    select rusher_player_id as player_id, 'rushing' as board,
           game_id, play_id, week, home, down, qtr, yardline_100, score_differential, lane,
           if(official, rush_attempt, null) as rushing_carries,
           if(official, coalesce(rushing_yards, 0), null) as rushing_yards,
           if(official, if(lateral_rusher_player_id is null, rush_touchdown, 0), null)
               as rushing_touchdowns,
           if(qb_kneel = 0, epa, null) as rushing_epa
    from regular
    where rusher_player_id is not null
    union all by name
    select lateral_rusher_player_id as player_id, 'rushing' as board,
           game_id, play_id, week, home, down, qtr, yardline_100, score_differential,
           0 as rushing_carries,
           coalesce(lateral_rushing_yards, 0) as rushing_yards,
           rush_touchdown as rushing_touchdowns
    from regular
    where lateral_rusher_player_id is not null and official
),
receiving as (
    select receiver_player_id as player_id, 'receiving' as board,
           game_id, play_id, week, home, down, qtr, yardline_100, score_differential, depth, side,
           if(official, 1, null) as receiving_targets,
           if(official, complete_pass, null) as receiving_catches,
           if(official, coalesce(receiving_yards, 0), null) as receiving_yards,
           if(official, yards_after_catch, null) as receiving_yards_after_catch,
           if(official, if(lateral_receiver_player_id is null, pass_touchdown, 0), null)
               as receiving_touchdowns,
           if(official, interception, null) as receiving_interceptions,
           epa as receiving_epa
    from regular
    where receiver_player_id is not null
    union all by name
    select lateral_receiver_player_id as player_id, 'receiving' as board,
           game_id, play_id, week, home, down, qtr, yardline_100, score_differential,
           0 as receiving_targets,
           0 as receiving_catches,
           coalesce(lateral_receiving_yards, 0) as receiving_yards,
           pass_touchdown as receiving_touchdowns
    from regular
    where lateral_receiver_player_id is not null and official
)
select * from passing
union all by name
select * from rushing
union all by name
select * from receiving
order by week, game_id, play_id, board, player_id
