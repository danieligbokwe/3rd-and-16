-- team_stats: each team's plain season stats, for what it did and what it allowed.
-- Grain: one row per team per side (team + side), over the games in team_games.
-- Reads: team_games, team_results. Which plays count is explained in team_games.sql.
--
-- points_per_game: final scores from the schedule, so defensive and kicking points count.
-- yards_per_play: yards gained on passes and runs, with sacks as lost yards. Two-point tries are
--   left out. Official figures also count kneels and spikes, so they run about 0.1 lower.
-- epa_per_play, epa_per_pass, epa_per_run: average expected points added (nflverse model),
--   two-point tries included, as in the unit scores.
-- success_rate: percentage of those same plays that raised expected points (EPA above zero).
-- third_down_rate: percentage of third downs turned into a first down or touchdown by the play
--   itself. First downs given by a penalty do not count, as in official stats. Official figures
--   also count kneels and spikes as failures, so they run about half a point lower.
-- turnovers_per_game: interceptions thrown plus fumbles lost, on kicks too, as in official stats.
-- The defense side holds the opponents' numbers, so its turnovers are the ones it took away.
with sides as (
    select off as team, 'offense' as side, * from team_games
    union all
    select def as team, 'defense' as side, * from team_games
)
select sides.team, side,
       count(*) as games,
       avg(points) as points_per_game,
       sum(yards) / sum(yardage_plays) as yards_per_play,
       sum(epa_sum) / sum(plays) as epa_per_play,
       sum(pass_epa) / sum(dropbacks) as epa_per_pass,
       sum(run_epa) / sum(carries) as epa_per_run,
       100 * sum(successes) / sum(plays) as success_rate,
       100 * sum(third_downs_converted) / sum(third_downs) as third_down_rate,
       avg(turnovers) as turnovers_per_game
from sides
-- Points are the final score of the team on offense, whichever side the row is for.
-- A game missing from the schedule keeps its row, so pipeline/team_pages.py can see the mismatch.
left join team_results on sides.game_id = team_results.game_id and sides.off = team_results.team
group by sides.team, side
order by sides.team, side
