-- qb_leaderboard: average expected points added (EPA) per throw or sack, best first.
-- EPA is how much a play changed the points a team can expect to score.
-- Grain: one row per quarterback, regular season to date.
-- Reads: plays. Variables: through_week, min_plays.
-- Scrambles are left out because they have no passer, as in the numbers in tests/test_plays.py.
-- Two-point attempts are included.
select
    passer_player_id as player_id,
    -- The latest spelling and team, for players who changed either
    arg_max(passer_player_name, (week, play_id)) as player,
    arg_max(posteam, (week, play_id)) as team,
    count(*) as plays,
    avg(epa) as epa_per_play,
    avg(cpoe) as cpoe
from plays
where qb_dropback = 1
  and season_type = 'REG'
  and week <= getvariable('through_week')
  and passer_player_id is not null
group by passer_player_id
having count(*) >= getvariable('min_plays')
order by epa_per_play desc
