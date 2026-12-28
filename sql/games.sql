-- games: every game on one season's schedule, in the order they are played.
-- Grain: one row per game (game_id). A playoff game is left out until both teams are known.
-- Reads: team_results, for the scores that are final, and schedule (nflverse). Variable: season.
--   gametime: Eastern time, blank until the league sets it. Until about a week before, the schedule
--     has one placeholder time for all 16 games of the last week, so a week like that has no times
--     yet. No week since 2000 was really played that way.
--   neutral: at neither team's own stadium. home_team is still the schedule's home team.
--   spread_line: how many points the betting line favors the home team by, below 0 for the away
--     team. Blank once the game is final, or when there is no line yet.
with unset_weeks as (
    select week
    from schedule
    where season = getvariable('season')
    group by week
    having count(*) > 1 and count(distinct gametime) = 1
)
select game_id, week, game_type, gameday,
       if(result is null and week in (from unset_weeks), null, gametime) as gametime,
       opponent as away_team, team as home_team,
       location = 'Neutral' as neutral, stadium,
       opponent_points as away_points, points as home_points,
       result is not null and overtime is not distinct from 1 as overtime,
       if(result is null, spread_line, null) as spread_line
from team_results
join (select game_id, gametime, location, stadium, overtime, spread_line from schedule)
    using (game_id)
where home and team is not null and opponent is not null
order by gameday, gametime nulls last, game_id
