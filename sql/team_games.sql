-- team_games: the counts behind every unit score and team stat.
-- Grain: one row per offense per game (game_id + off), regular season.
-- Reads: plays, Pro Football Reference weekly passing and rushing. Variables: pass_path, rush_path.
-- The defense in each row is graded on the same counts, seen from the other side.
-- Plays are passes and runs with an EPA value, so kneels, spikes, kicks and plays wiped out by a
-- penalty are left out of every count except turnovers.
-- Passes include sacks and scrambles. Runs are designed runs only.
--
-- Pressures, hits and yards before contact are recorded by people who watch each game. A few games
-- a season are never charted, and the source then shows zeros for both teams. Those are blank here,
-- not zero (D-018). pass_charted and rush_charted are 1 or 0, and blank until the game is in the
-- source at all.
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
           sum(case when is_dropback then epa else 0 end) as pass_epa,
           sum(case when is_run then epa else 0 end) as run_epa,
           sum(success) as successes,
           -- Two-point tries have no down and their yards are not official
           sum((two_point_attempt = 0)::int) as yardage_plays,
           sum(case when two_point_attempt = 0 then yards_gained else 0 end) as yards,
           sum(third_down_converted) as third_downs_converted,
           sum(third_down_converted + third_down_failed) as third_downs,
           sum((pass_attempt = 1 and sack = 0 and two_point_attempt = 0)::int) as throws,
           sum(case when two_point_attempt = 0 then complete_pass else 0 end) as completions,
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
-- Turnovers are interceptions thrown plus fumbles lost, on every kind of play, kicks included.
-- Each is charged to the team that lost the ball, so a defender who fumbles an interception back
-- counts too. Two-point tries do not count.
lost_balls as (
    select game_id, posteam as team
    from plays
    where season_type = 'REG' and interception = 1 and two_point_attempt = 0
    union all
    -- No recovering team means the ball went out of the end zone, which is also a turnover
    select game_id, fumbled_1_team
    from plays
    where season_type = 'REG' and fumble_lost = 1 and two_point_attempt = 0
      and fumble_recovery_1_team is distinct from fumbled_1_team
    union all
    -- The second fumble was lost if the other team got it, or if the first one was not lost. Files
    -- up to 2023 leave its team blank when one player fumbles twice, so it is the first one's team.
    select game_id, coalesce(fumbled_2_team, fumbled_1_team) as team
    from plays
    where season_type = 'REG' and fumble_lost = 1 and two_point_attempt = 0
      and (fumble_recovery_2_team <> team or fumble_recovery_1_team = fumbled_1_team)
),
giveaways as (
    select game_id, team, count(*) as turnovers
    from lost_balls
    group by all
),
-- A game with none of these counts was never charted. Every charted game since 2018 has some.
charted as (
    select game_id, max(passing_seen) as pass_charted, max(rushing_seen) as rush_charted
    from (
        select game_id, null as rushing_seen,
               (sum(times_blitzed + times_hurried + times_hit
                    + passing_drops + passing_bad_throws) > 0)::int as passing_seen
        from read_parquet(getvariable('pass_path'))
        group by game_id
        union all by name
        select game_id, (sum(rushing_yards_after_contact) > 0)::int as rushing_seen
        from read_parquet(getvariable('rush_path'))
        group by game_id
    )
    group by game_id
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
select offense.*, pass_charted, rush_charted, pfr_carries,
       case when pass_charted = 1 then pressures end as pressures,
       case when pass_charted = 1 then hits end as hits,
       case when rush_charted = 1 then yards_before_contact end as yards_before_contact,
       -- A true zero: the game's plays are here and none was a turnover
       coalesce(turnovers, 0) as turnovers
from offense
left join giveaways on offense.game_id = giveaways.game_id and offense.off = giveaways.team
left join charted on offense.game_id = charted.game_id
left join passing on offense.game_id = passing.game_id and offense.off = passing.team
left join rushing on offense.game_id = rushing.game_id and offense.off = rushing.team
order by week, game_id, off
