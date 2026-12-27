-- player_stats: each player's regular season so far, with the facts shown on their page.
-- Grain: one row per player with a line in a box score or a snap on offense or defense
--   (player_id).
-- Reads: player_games, player_plays, qb_leaderboard (with min_plays = 1), and roster and players
--   (nflverse). Variable: today (YYYY-MM-DD).
--
-- has_page: whether the player has a page on the site (D-026). It takes a snap on offense or
--   defense, and it leaves out offensive linemen, kickers, punters and long snappers, who have no
--   numbers of their own here.
--
-- Stats are named after the site's leaderboards. Counts are official totals.
--   games: games played, also those without a box score line.
--   passing_epa_per_play, passing_cpoe: defined in qb_leaderboard.sql.
--   rushing_epa_per_carry, receiving_epa_per_target: average expected points added (nflverse model)
--     on every run by the player except kneel-downs, or every throw to them. Two-point tries are
--     included, as they are for passers and teams, though not in carries or targets.
--   receiving_yards_after_catch: yards the player added after their own catches. Yards after a
--     teammate's lateral are in receiving_yards only.
--   rushing_runs_of_20, receiving_catches_of_20: plays of 20 yards or more.
--   defense_tackles: solo plus assisted.
-- A board is blank for a player it does not suit. It takes a throw, a carry or a target this
-- season: a guard who once took a lateral, or a receiver sacked on a trick play, gets none.
-- player_games.sql says who counts as a defender.
-- team is the last one the player has played for. team_games is how many games it has played, which
-- sets the league's minimum for rate titles.
-- The other facts come from the roster and are blank for a player who is not on it:
--   number: also blank when the roster has the player on another team, which may give a new number.
--   birth_date (YYYY-MM-DD), and age in full years today.
--   years: seasons of experience, 0 for a rookie.
-- The draft and the first season come from players. draft_year is blank for a player who was not
-- drafted. draft_pick counts from the first round, and draft_team is the team's present code.
with totals as (
    select player_id,
           -- The latest spelling, position and team, for players who changed one
           arg_max(name, week) as name,
           arg_max(position, week) as position,
           arg_max(team, week) as team,
           count(*) as games,
           coalesce(sum(offense_snaps + defense_snaps), 0) > 0 as on_field,
           sum(defense_sacks) as defense_sacks,
           sum(defense_interceptions) as defense_interceptions,
           sum(defense_tackles) as defense_tackles,
           sum(defense_tackles_for_loss) as defense_tackles_for_loss,
           sum(defense_qb_hits) as defense_qb_hits,
           sum(defense_passes_defended) as defense_passes_defended,
           sum(defense_forced_fumbles) as defense_forced_fumbles
    from player_games
    group by player_id
    having bool_or(in_box_score) or on_field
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
    having sum(passing_attempts) > 0
),
runners as (
    select player_id,
           sum(rushing_yards) as rushing_yards,
           sum(rushing_touchdowns) as rushing_touchdowns,
           sum(rushing_carries) as rushing_carries,
           sum(rushing_runs_of_20) as rushing_runs_of_20,
           sum(rushing_first_downs) as rushing_first_downs
    from player_games
    group by player_id
    having sum(rushing_carries) > 0
),
receivers as (
    select player_id,
           sum(receiving_yards) as receiving_yards,
           sum(receiving_catches) as receiving_catches,
           sum(receiving_touchdowns) as receiving_touchdowns,
           sum(receiving_targets) as receiving_targets,
           sum(receiving_yards_after_catch) as receiving_yards_after_catch,
           sum(receiving_catches_of_20) as receiving_catches_of_20
    from player_games
    group by player_id
    having sum(receiving_targets) > 0
),
expected_points as (
    select player_id,
           avg(rushing_epa) as epa_per_carry,
           avg(receiving_epa) as epa_per_target
    from player_plays
    group by player_id
),
team_games as (
    select team, count(distinct game_id) as team_games
    from player_games
    group by team
),
records as (
    select gsis_id as player_id, display_name, position, position_group,
           draft_year, draft_round, draft_pick, draft_team, rookie_season as first_season
    from players
)
select totals.* exclude (name, position, on_field),
       -- Someone who is in no box score has neither in totals
       coalesce(name, display_name) as name,
       coalesce(depth_chart_position, roster.position, totals.position, records.position)
           as position,
       coalesce(
           (on_field or passing_attempts > 0 or rushing_carries > 0 or receiving_targets > 0)
               and coalesce(position_group, '') not in ('OL', 'SPEC'),
           false) as has_page,
       team_games,

       passers.* exclude (player_id),
       100 * passing_completions / passing_attempts as passing_completion_rate,
       passing_yards / passing_attempts as passing_yards_per_attempt,
       if(passing_attempts > 0, epa_per_play, null) as passing_epa_per_play,
       if(passing_attempts > 0, cpoe, null) as passing_cpoe,

       runners.* exclude (player_id),
       rushing_yards / rushing_carries as rushing_yards_per_carry,
       if(rushing_carries > 0, epa_per_carry, null) as rushing_epa_per_carry,

       receivers.* exclude (player_id),
       receiving_yards / nullif(receiving_catches, 0) as receiving_yards_per_catch,
       if(receiving_targets > 0, epa_per_target, null) as receiving_epa_per_target,

       if(roster.team = totals.team, jersey_number, null) as number,
       -- Inches to feet and inches: 76 is 6-4
       (height::int // 12) || '-' || (height::int % 12) as height,
       nullif(weight, 0) as weight,
       birth_date::varchar as birth_date,
       date_sub('year', birth_date, getvariable('today')::date) as age,
       -- Some seasons have blank colleges, or web code for the & in Texas A&M
       nullif(replace(college, '&amp;', '&'), '') as college,
       years_exp as years,
       draft_year, draft_round, draft_pick, draft_team, first_season
from totals
join team_games using (team)
left join passers using (player_id)
left join runners using (player_id)
left join receivers using (player_id)
left join expected_points using (player_id)
left join qb_leaderboard using (player_id)
left join roster on roster.gsis_id = totals.player_id
left join records using (player_id)
order by player_id
