-- predictor_games: every game since a given season, with what was known before kickoff and the
-- result.
-- Grain: one row per game (game_id), playoffs included.
-- Reads: schedule (nflverse). Variables: first_season, today (YYYY-MM-DD).
--
-- Known before kickoff:
--   home, away: current team codes. The schedule keeps OAK, SD and STL for older seasons.
--   home_edge: 1 if the home team plays in its own stadium, 0 at a neutral site.
--   rest_edge: the home team's days since its last game, minus the away team's.
--   home_passer, away_passer: the starting quarterback the schedule lists, before or after the game.
--     It is sometimes wrong: in 2024 the listed starter never threw in 33 of 570 cases.
-- The betting line, which our predictions are compared with and never use:
--   line_points: points the home team is favored by, below 0 for the away team.
--   line_chance: the home team's chance to win. A price of -150 means 150 / 250 = 60%, and +130
--     means 100 / 230 = 43%. The two add up to more than 100%, which is the bookmaker's cut, so
--     each is divided by their sum.
-- The result:
--   margin: home points minus away points. Blank until the day after the game, because a score can
--     appear in the schedule before the game is over.
with prices as (
    select game_id,
           if(home_moneyline < 0, -home_moneyline / (100 - home_moneyline),
              100 / (100 + home_moneyline)) as home_price,
           if(away_moneyline < 0, -away_moneyline / (100 - away_moneyline),
              100 / (100 + away_moneyline)) as away_price
    from schedule
)
select game_id, season, week, game_type, gameday, gametime,
       case home_team when 'OAK' then 'LV' when 'SD' then 'LAC' when 'STL' then 'LA'
            else home_team end as home,
       case away_team when 'OAK' then 'LV' when 'SD' then 'LAC' when 'STL' then 'LA'
            else away_team end as away,
       (location = 'Home')::int as home_edge,
       (home_rest - away_rest)::int as rest_edge,
       home_qb_id as home_passer, away_qb_id as away_passer,
       spread_line as line_points,
       home_price / (home_price + away_price) as line_chance,
       if(gameday < getvariable('today'), home_score - away_score, null) as margin
from schedule
join prices using (game_id)
where season >= getvariable('first_season') and home_team is not null and away_team is not null
order by season, week, gameday, game_id
