-- player_comparison: what each player is judged on next to others who play the same position.
-- Grain: one row per player in a group (player_id).
-- Reads: player_stats, player_games, players (nflverse).
--
-- comparison_group is QB, RB (fullbacks included), WR or TE for the offense. For the defense it is
-- where the player lines up, from the league's tracking data, because official positions do not
-- tell edge rushers from other linebackers: EDGE, DL, LB, CB or S. Someone who plays both ways is
-- compared with defenders. Everyone else has no group.
--
-- Rates are percentages unless they say otherwise. Those not listed here are in player_stats.sql.
--   snap_share: the player's share of all the team's defensive snaps this season, missed games
--     included. After a trade that is the old team's snaps up to then and the new team's since. A
--     team's snaps are its players' added up and divided by the eleven on the field.
--   target_share: share of the team's targets, in the games the player was in.
--   sack_rate: sacks per throw or sack.
--   ten_yard_run_rate: share of carries that gained 10 yards or more.
--   yac_per_catch: yards after the catch, per catch.
with team_games as (
    select team, week, game_id,
           sum(receiving_targets) as team_targets,
           sum(defense_snaps) / 11 as team_snaps
    from player_games
    group by all
),
stints as (
    -- Each game tells the team until the next one, and the first game also the team before it
    select player_id, team,
           if(lag(week) over games is null, 0, week) as first_week,
           lead(week, 1, 100) over games as next_game
    from player_games
    window games as (partition by player_id order by week)
),
seasons as (
    select player_id, sum(team_snaps) as team_snaps
    from stints
    join team_games using (team)
    where week >= first_week and week < next_game
    group by player_id
),
own as (
    select player_id,
           sum(rushing_runs_of_10) as runs_of_10,
           sum(defense_snaps) as defense_snaps,
           sum(team_targets) as team_targets
    from player_games
    join team_games using (team, game_id)
    group by player_id
)
select player_id,
       case when ngs_position = 'EDGE' then 'EDGE'
            when ngs_position = 'INTERIOR_LINE' then 'DL'
            when ngs_position = 'MLB' then 'LB'
            when ngs_position in ('CB', 'SLOT_CB') then 'CB'
            when ngs_position in ('SAFETY', 'HIGH_SAFETY') then 'S'
            when player_stats.position in ('RB', 'FB', 'HB') then 'RB'
            when player_stats.position in ('QB', 'WR', 'TE') then player_stats.position
            end as comparison_group,
       100 * own.defense_snaps / seasons.team_snaps as snap_share,

       passing_epa_per_play as epa_per_play,
       passing_completion_rate as completion_rate,
       passing_cpoe as cpoe,
       passing_yards_per_attempt as yards_per_attempt,
       100 * passing_touchdowns / passing_attempts as touchdown_rate,
       100 * passing_interceptions / passing_attempts as interception_rate,
       100 * passing_sacks_taken / (passing_attempts + passing_sacks_taken) as sack_rate,

       rushing_epa_per_carry as epa_per_carry,
       rushing_yards_per_carry as yards_per_carry,
       rushing_yards / games as rushing_yards_per_game,
       100 * rushing_first_downs / rushing_carries as first_down_rate,
       100 * runs_of_10 / rushing_carries as ten_yard_run_rate,

       receiving_epa_per_target as epa_per_target,
       -- A running back nobody has thrown to has a true zero
       coalesce(receiving_yards, 0) / games as receiving_yards_per_game,
       100 * receiving_catches / receiving_targets as catch_rate,
       receiving_yards_per_catch as yards_per_catch,
       receiving_yards_after_catch / nullif(receiving_catches, 0) as yac_per_catch,
       100 * receiving_targets / own.team_targets as target_share,

       defense_tackles as tackles,
       defense_tackles_for_loss as tackles_for_loss,
       defense_sacks as sacks,
       defense_qb_hits as qb_hits,
       defense_passes_defended as passes_defended,
       defense_interceptions as interceptions,
       defense_forced_fumbles as forced_fumbles
from player_stats
join own using (player_id)
join seasons using (player_id)
left join players on gsis_id = player_id
where comparison_group is not null
order by player_id
