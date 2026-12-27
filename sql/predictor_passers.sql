-- predictor_passers: what each passer's plays were worth in each game.
-- Grain: one row per passer per game (game_id + team + passer), playoffs included.
-- Reads: plays.
-- Dropbacks are counted as in team_games.sql: throws, sacks and scrambles with an EPA value.
select season, week, game_id, posteam as team, id as passer,
       count(*) as dropbacks,
       sum(epa) as epa
from plays
where play_type in ('pass', 'run') and epa is not null and qb_dropback = 1 and id is not null
group by all
order by week, game_id, team, passer
