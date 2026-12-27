-- player_seasons: every regular season of each player's career, for the table on their page.
-- Grain: one row per player and season (player_id + season), for the players in player_stats.
-- Reads: nflverse season stats and Pro Football Reference snap counts of all seasons before this
--   one, players (nflverse), and player_games for this one.
--   Variables: season, and past_stats and past_snaps, which are lists of files.
--
-- Columns mean the same as in player_games, and a board is blank for the same reasons. So these are
-- complete official totals, down to a quarterback's one touchdown after a lateral. Where the source
-- is wrong about an old season, the league's own numbers in official_passing take its place.
--   team: the last one of that season, under its present code.
--   games: the season stats leave out games in which a player did not make the box score. Snap
--     counts have those, so the higher of the two is used. Snap counts start in 2013.
-- This season never comes from the season stats, which can hold part of a week that is not finished.
-- They have no expected points here because they count those in another way.
-- The source has 0 for what was not recorded at the time, which is blank here: targets from 2003
-- to 2008, hits on the quarterback from 2003 to 2005, and tackles for loss from 2003 to 2011.
with official_passing as (
    -- The seasons that nflverse has wrong, of the quarterbacks who played before 2012 and still do.
    -- In 2011 it counts eight plays by Stafford twice (week 13, at New Orleans) and lacks a
    -- completion of 7 yards by Rodgers (week 14). The other four seasons are one sack off.
    -- From nfl.com/players/matthew-stafford/stats/career, and the same for the other two.
    from (values
        ('00-0026498', 2009, 201, 377, 2267, 24),  -- Matthew Stafford
        ('00-0026498', 2011, 421, 663, 5038, 36),
        ('00-0023459', 2009, 350, 541, 4434, 50),  -- Aaron Rodgers
        ('00-0023459', 2011, 343, 502, 4643, 36),
        ('00-0026158', 2008, 257, 428, 2971, 32),  -- Joe Flacco
        ('00-0026158', 2009, 315, 499, 3613, 36)
    ) as official(player_id, season, completions, attempts, passing_yards, sacks_suffered)
),
past_stats as (
    select source.* replace (
               coalesce(official.completions, source.completions) as completions,
               coalesce(official.attempts, source.attempts) as attempts,
               coalesce(official.passing_yards, source.passing_yards) as passing_yards,
               coalesce(official.sacks_suffered, source.sacks_suffered) as sacks_suffered
           )
    from read_parquet(getvariable('past_stats'), union_by_name = true) as source
    left join official_passing as official using (player_id, season)
    where source.player_id in (select player_id from player_stats)
),
past_snaps as (
    select gsis_id as player_id, season,
           count(distinct game_id) as games_on_field,
           max(defense_pct) as most_defense,
           arg_max(team, week) as team
    from read_parquet(getvariable('past_snaps'), union_by_name = true)
    join players on pfr_id = pfr_player_id
    where game_type = 'REG' and offense_snaps + defense_snaps + st_snaps > 0
      and gsis_id in (select player_id from player_stats)
    group by all
),
past as (
    select *,
           attempts > 0 or sacks_suffered > 0 as threw,
           carries > 0 or rushing_yards <> 0 or rushing_tds > 0 as ran,
           targets > 0 or receiving_yards <> 0 or receiving_tds > 0 as received,
           position_group in ('DL', 'LB', 'DB') or most_defense >= 0.5 as defends
    from past_stats
    full join past_snaps using (player_id, season)
)
select player_id, season,
       case coalesce(team, recent_team)
           when 'OAK' then 'LV' when 'SD' then 'LAC' when 'STL' then 'LA'
           else coalesce(team, recent_team) end as team,
       greatest(games, games_on_field) as games,

       if(threw, completions, null) as passing_completions,
       if(threw, attempts, null) as passing_attempts,
       if(threw, passing_yards, null) as passing_yards,
       if(threw, passing_tds, null) as passing_touchdowns,
       if(threw, passing_interceptions, null) as passing_interceptions,
       if(threw, sacks_suffered, null) as passing_sacks_taken,

       if(ran, carries, null) as rushing_carries,
       if(ran, rushing_yards, null) as rushing_yards,
       if(ran, rushing_tds, null) as rushing_touchdowns,

       if(received and season not between 2003 and 2008, targets, null) as receiving_targets,
       if(received, receptions, null) as receiving_catches,
       if(received, receiving_yards, null) as receiving_yards,
       if(received, receiving_tds, null) as receiving_touchdowns,

       if(defends, def_tackles_solo + def_tackles_with_assist + def_tackle_assists, null)
           as defense_tackles,
       if(defends and season not between 2003 and 2011, def_tackles_for_loss, null)
           as defense_tackles_for_loss,
       if(defends, def_sacks, null) as defense_sacks,
       if(defends and season not between 2003 and 2005, def_qb_hits, null) as defense_qb_hits,
       if(defends, def_interceptions, null) as defense_interceptions,
       if(defends, def_pass_defended, null) as defense_passes_defended,
       if(defends, def_fumbles_forced, null) as defense_forced_fumbles
from past
union all by name
select player_id, getvariable('season') as season, arg_max(team, week) as team, count(*) as games,

       sum(passing_completions) as passing_completions,
       sum(passing_attempts) as passing_attempts,
       sum(passing_yards) as passing_yards,
       sum(passing_touchdowns) as passing_touchdowns,
       sum(passing_interceptions) as passing_interceptions,
       sum(passing_sacks_taken) as passing_sacks_taken,

       sum(rushing_carries) as rushing_carries,
       sum(rushing_yards) as rushing_yards,
       sum(rushing_touchdowns) as rushing_touchdowns,

       sum(receiving_targets) as receiving_targets,
       sum(receiving_catches) as receiving_catches,
       sum(receiving_yards) as receiving_yards,
       sum(receiving_touchdowns) as receiving_touchdowns,

       sum(defense_tackles) as defense_tackles,
       sum(defense_tackles_for_loss) as defense_tackles_for_loss,
       sum(defense_sacks) as defense_sacks,
       sum(defense_qb_hits) as defense_qb_hits,
       sum(defense_interceptions) as defense_interceptions,
       sum(defense_passes_defended) as defense_passes_defended,
       sum(defense_forced_fumbles) as defense_forced_fumbles
from player_games
where player_id in (select player_id from player_stats)
group by player_id
order by player_id, season desc
