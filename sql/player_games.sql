-- player_games: what each player did in each game they played.
-- Grain: one row per player per game (player_id + game_id), regular season up to through_week.
-- Reads: nflverse weekly player stats, Pro Football Reference snap counts, player_plays, and
--   players (nflverse), which holds the player ids of both.
--   Variables: stats_path, snaps_path, through_week.
--
-- The weekly stats list only players who made the box score. Snap counts add the games someone
-- played without doing so, because the league counts those games too. in_box_score is false for
-- them.
--   snap_share: percent of the team's snaps on offense or on defense, whichever the player had more
--     of. 0 is a game on special teams only. Blank when there is no count, as are offense_snaps
--     and defense_snaps.
--
-- Columns are named after the site's leaderboards and hold official counts, so two-point tries are
-- not in them. They are blank, not 0, where a board does not apply:
--   passing: no throw or sack taken in the game.
--   rushing, receiving: no carry or target, and no yards after a teammate's lateral. Those yards
--     count for whoever gains them, without a carry, a target or a catch.
--     receiving_yards_after_catch and receiving_catches_of_20 are about the player's own catches,
--     so they leave those yards out.
--   defense: not a defender. A defender has a defensive position, or was in for half of the
--     team's defensive snaps in some game, so someone who plays both ways gets both sides. Others
--     make a tackle after a turnover, or go in to knock down one last throw.
-- Expected points (EPA) are averages over the plays in player_plays.sql, two-point tries included
-- and spikes and kneel-downs left out. So is passing_cpoe, defined in qb_leaderboard.sql.
with box_scores as (
    select *
    from read_parquet(getvariable('stats_path'))
    where season_type = 'REG' and week <= getvariable('through_week')
),
snaps as (
    select gsis_id as player_id, snap_counts.game_id, snap_counts.week,
           offense_snaps, defense_snaps, defense_pct,
           -- Pro Football Reference keeps the Raiders as OAK before 2020; box scores use LV
           if(snap_counts.team = 'OAK', 'LV', snap_counts.team) as team,
           100 * if(defense_snaps > offense_snaps, defense_pct, offense_pct) as snap_share
    from read_parquet(getvariable('snaps_path')) as snap_counts
    join players on pfr_id = pfr_player_id
    where snap_counts.game_type = 'REG' and snap_counts.week <= getvariable('through_week')
      and offense_snaps + defense_snaps + st_snaps > 0
),
averages as (
    select player_id, game_id,
           avg(passing_epa) as passing_epa_per_play,
           avg(passing_cpoe) as cpoe_from_plays,
           avg(rushing_epa) as rushing_epa_per_carry,
           avg(receiving_epa) as receiving_epa_per_target
    from player_plays
    group by all
),
own_catches as (
    -- The box scores count yards after a teammate's lateral in both of these too
    select player_id, game_id,
           sum(receiving_yards_after_catch) as yards_after_own_catches,
           count(*) filter (receiving_yards >= 20) as catches_of_20
    from player_plays
    where receiving_catches = 1
    group by all
),
defenders as (
    select player_id from box_scores where position_group in ('DL', 'LB', 'DB')
    union
    select player_id from snaps where defense_pct >= 0.5
    union
    -- Those who have played without making a box score, which would give their position
    select gsis_id from players
    where position_group in ('DL', 'LB', 'DB')
      and gsis_id not in (select player_id from box_scores)
),
played as (
    select * exclude (week, team),
           coalesce(box_scores.week, snaps.week) as week,
           coalesce(box_scores.team, snaps.team) as team,
           box_scores.week is not null as in_box_score,
           attempts > 0 or sacks_suffered > 0 as threw,
           carries > 0 or rushing_yards <> 0 or rushing_tds > 0 as ran,
           targets > 0 or receiving_yards <> 0 or receiving_tds > 0 as received,
           player_id in (select player_id from defenders) as defends
    from box_scores
    left join own_catches using (player_id, game_id)
    full join snaps using (player_id, game_id)
    left join averages using (player_id, game_id)
)
select player_id, game_id, week, team, player_display_name as name, position, in_box_score,
       snap_share, offense_snaps, defense_snaps,

       if(threw, passing_yards, null) as passing_yards,
       if(threw, passing_tds, null) as passing_touchdowns,
       if(threw, passing_interceptions, null) as passing_interceptions,
       if(threw, completions, null) as passing_completions,
       if(threw, attempts, null) as passing_attempts,
       if(threw, sacks_suffered, null) as passing_sacks_taken,
       if(threw, passing_epa_per_play, null) as passing_epa_per_play,
       if(threw, cpoe_from_plays, null) as passing_cpoe,

       if(ran, rushing_yards, null) as rushing_yards,
       if(ran, rushing_tds, null) as rushing_touchdowns,
       if(ran, carries, null) as rushing_carries,
       if(ran, rushing_10, null) as rushing_runs_of_10,
       if(ran, rushing_20, null) as rushing_runs_of_20,
       if(ran, rushing_first_downs, null) as rushing_first_downs,
       if(ran, rushing_epa_per_carry, null) as rushing_epa_per_carry,

       if(received, receiving_yards, null) as receiving_yards,
       if(received, receptions, null) as receiving_catches,
       if(received, receiving_tds, null) as receiving_touchdowns,
       if(received, targets, null) as receiving_targets,
       if(received, coalesce(yards_after_own_catches, 0), null) as receiving_yards_after_catch,
       if(received, coalesce(catches_of_20, 0), null) as receiving_catches_of_20,
       if(received, receiving_epa_per_target, null) as receiving_epa_per_target,

       -- A defender who played and is not in the box score has a true zero
       if(defends, coalesce(def_sacks, 0), null) as defense_sacks,
       if(defends, coalesce(def_interceptions, 0), null) as defense_interceptions,
       if(defends,
          coalesce(def_tackles_solo + def_tackles_with_assist + def_tackle_assists, 0),
          null) as defense_tackles,
       if(defends, coalesce(def_tackles_for_loss, 0), null) as defense_tackles_for_loss,
       if(defends, coalesce(def_qb_hits, 0), null) as defense_qb_hits,
       if(defends, coalesce(def_pass_defended, 0), null) as defense_passes_defended,
       if(defends, coalesce(def_fumbles_forced, 0), null) as defense_forced_fumbles
from played
order by week, game_id, team, player_id
