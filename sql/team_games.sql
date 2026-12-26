-- team_games: the counts behind every unit score.
-- Grain: one row per offense per game (game_id + off), regular season.
-- Reads: plays, Pro Football Reference weekly passing and rushing. Variables: pass_path, rush_path.
-- The defense in each row is graded on the same counts, seen from the other side.
with scored_plays as (
    select *,
           qb_dropback = 1 as is_dropback,
           rush_attempt = 1 and qb_scramble = 0 and qb_kneel = 0 and qb_dropback = 0 as is_run,
           -- Not sacked or hit, so the result says more about the secondary. Pressured throws count.
           qb_dropback = 1 and sack = 0 and qb_hit = 0 as is_clean
    from plays
    where season_type = 'REG' and play_type in ('pass', 'run') and epa is not null
),
offense as (
    select season, week, game_id, posteam as off, defteam as def,
           max((posteam = home_team)::int) as home,
           count(*) as plays,
           sum(epa) as epa_sum,
           sum(is_dropback::int) as dropbacks,
           sum(sack) as sacks,
           sum(is_run::int) as carries,
           sum((is_run and yards_gained <= 0)::int) as stuffs,
           sum((is_run and success = 1)::int) as rush_success,
           -- Adjusted line yards: losses count 120%, 0 to 4 in full, 5 to 10 half, then nothing
           sum(case when not is_run then 0
                    when yards_gained < 0 then 1.2 * yards_gained
                    when yards_gained <= 4 then yards_gained
                    else 4 + 0.5 * (least(yards_gained, 10) - 4) end) as line_yards,
           sum(is_clean::int) as clean_dropbacks,
           sum(case when is_clean then epa else 0 end) as clean_epa,
           sum((is_clean and yards_gained >= 20)::int) as explosive,
           sum(cpoe) as cpoe_sum,
           count(cpoe) as cpoe_n
    from scored_plays
    group by all
),
-- Pro Football Reference keeps the Raiders as OAK before 2020; play-by-play uses LV
passing as (
    select game_id, if(team = 'OAK', 'LV', team) as team,
           sum(times_pressured) as pressures, sum(times_hit) as hits
    from read_parquet(getvariable('pass_path'))
    group by all
),
rushing as (
    select game_id, if(team = 'OAK', 'LV', team) as team,
           sum(carries) as pfr_carries, sum(rushing_yards_before_contact) as yards_before_contact
    from read_parquet(getvariable('rush_path'))
    group by all
)
select offense.*, pressures, hits, pfr_carries, yards_before_contact
from offense
left join passing on offense.game_id = passing.game_id and offense.off = passing.team
left join rushing on offense.game_id = rushing.game_id and offense.off = rushing.team
order by week, game_id, off
