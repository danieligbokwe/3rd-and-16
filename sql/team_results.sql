-- team_results: every game on one season's schedule, seen from each team's side.
-- Grain: one row per team per game (game_id + team), playoffs included.
-- Reads: schedule (nflverse). Variables: season, today (YYYY-MM-DD).
-- points, opponent_points and result are blank until the day after the game, because a score can
-- appear in the schedule before the game is over.
-- home is the schedule's home team, also at a neutral site.
with games as (
    select season, week, game_id, game_type, gameday,
           -- The schedule keeps the Raiders as OAK before 2020; play-by-play uses LV
           if(home_team = 'OAK', 'LV', home_team) as home_team,
           if(away_team = 'OAK', 'LV', away_team) as away_team,
           if(gameday < getvariable('today'), home_score, null) as home_score,
           if(gameday < getvariable('today'), away_score, null) as away_score
    from schedule
    where season = getvariable('season')
),
sides as (
    select season, week, game_id, game_type, gameday, home_team as team, away_team as opponent,
           true as home, home_score as points, away_score as opponent_points
    from games
    union all
    select season, week, game_id, game_type, gameday, away_team, home_team,
           false, away_score, home_score
    from games
)
select *,
       case when points > opponent_points then 'W'
            when points < opponent_points then 'L'
            when points = opponent_points then 'T' end as result
from sides
order by week, game_id, home
