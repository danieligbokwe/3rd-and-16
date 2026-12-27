-- predictor_offense: how well each offense moved the ball in each game.
-- Grain: one row per offense per game (game_id + off), playoffs included.
-- Reads: plays.
-- The same plays count as in team_games.sql, passes and runs with an EPA value, and a test checks
-- that the two agree. That table stops at the regular season and needs pressure counts, which only
-- start in 2018.
select season, week, game_id, posteam as off, defteam as def,
       max((posteam = home_team)::int) as home,
       count(*) as plays,
       sum(epa) as epa_sum
from plays
where play_type in ('pass', 'run') and epa is not null
group by all
order by week, game_id, off
