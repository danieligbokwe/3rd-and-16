-- player_stats: each player's regular season so far, with the facts shown on their page.
-- Grain: one row per player with a line in a box score (player_id), through through_week.
-- Reads: player_games, player_plays, qb_leaderboard (with min_plays = 1), and roster (nflverse).
--   Variable: today (YYYY-MM-DD).
--
-- Stats are named after the site's leaderboards and are blank where a board does not apply. Which
-- games count for each board is explained in player_games.sql. Counts are official totals.
--   games: games played, also those without a box score line.
--   passing_epa_per_play, passing_cpoe: defined in qb_leaderboard.sql.
--   rushing_epa_per_carry, receiving_epa_per_target: average expected points added (nflverse model)
--     on every run by the player, or every throw to them. Two-point tries are included, as they are
--     for passers and teams, though not in carries or targets.
--   receiving_yards_after_catch: yards the receiver added after the catch.
--   rushing_runs_of_20, receiving_catches_of_20: plays of 20 yards or more.
--   defense_tackles: solo plus assisted.
-- team is the last one the player has played for. team_games is how many games it has played, which
-- sets the league's minimum for rate titles.
-- The other facts come from the roster and are blank for a player who is not on it:
--   number: also blank when the roster has the player on another team, which may give a new number.
--   age: in full years today. years: seasons of experience, 0 for a rookie.
with totals as (
    select player_id,
           -- The latest spelling, position and team, for players who changed one
           arg_max(name, week) as name,
           arg_max(position, week) as position,
           arg_max(team, week) as team,
           count(*) as games,

           sum(rushing_yards) as rushing_yards,
           sum(rushing_touchdowns) as rushing_touchdowns,
           sum(rushing_carries) as rushing_carries,
           sum(rushing_runs_of_20) as rushing_runs_of_20,
           sum(rushing_first_downs) as rushing_first_downs,

           sum(receiving_yards) as receiving_yards,
           sum(receiving_catches) as receiving_catches,
           sum(receiving_touchdowns) as receiving_touchdowns,
           sum(receiving_targets) as receiving_targets,
           sum(receiving_yards_after_catch) as receiving_yards_after_catch,
           sum(receiving_catches_of_20) as receiving_catches_of_20,

           sum(defense_sacks) as defense_sacks,
           sum(defense_interceptions) as defense_interceptions,
           sum(defense_tackles) as defense_tackles,
           sum(defense_tackles_for_loss) as defense_tackles_for_loss,
           sum(defense_qb_hits) as defense_qb_hits,
           sum(defense_passes_defended) as defense_passes_defended,
           sum(defense_forced_fumbles) as defense_forced_fumbles
    from player_games
    group by player_id
    having bool_or(in_box_score)
),
passers as (
    select player_id,
           sum(passing_yards) as passing_yards,
           sum(passing_touchdowns) as passing_touchdowns,
           sum(passing_interceptions) as passing_interceptions,
           sum(passing_completions) as passing_completions,
           sum(passing_attempts) as passing_attempts,
           sum(passing_sacks_taken) as passing_sacks_taken
    from player_games
    group by player_id
    -- A receiver who was only ever sacked, on a trick play, is not a passer
    having sum(passing_attempts) > 0
),
team_games as (
    select team, count(distinct game_id) as team_games
    from player_games
    group by team
),
expected_points as (
    select player_id,
           avg(rushing_epa) as epa_per_carry,
           avg(receiving_epa) as epa_per_target
    from player_plays
    group by player_id
)
select totals.* exclude (position),
       coalesce(depth_chart_position, roster.position, totals.position) as position,
       team_games,

       passers.* exclude (player_id),
       100 * passing_completions / passing_attempts as passing_completion_rate,
       passing_yards / passing_attempts as passing_yards_per_attempt,
       if(passing_attempts > 0, epa_per_play, null) as passing_epa_per_play,
       if(passing_attempts > 0, cpoe, null) as passing_cpoe,
       rushing_yards / nullif(rushing_carries, 0) as rushing_yards_per_carry,
       if(rushing_carries > 0, epa_per_carry, null) as rushing_epa_per_carry,
       receiving_yards / nullif(receiving_catches, 0) as receiving_yards_per_catch,
       if(receiving_targets > 0, epa_per_target, null) as receiving_epa_per_target,

       if(roster.team = totals.team, jersey_number, null) as number,
       -- Inches to feet and inches: 76 is 6-4
       (height::int // 12) || '-' || (height::int % 12) as height,
       nullif(weight, 0) as weight,
       date_sub('year', birth_date, getvariable('today')::date) as age,
       -- Some seasons have blank colleges, or web code for the & in Texas A&M
       nullif(replace(college, '&amp;', '&'), '') as college,
       years_exp as years
from totals
join team_games using (team)
left join passers using (player_id)
left join qb_leaderboard using (player_id)
left join expected_points using (player_id)
left join roster on roster.gsis_id = totals.player_id
order by player_id
