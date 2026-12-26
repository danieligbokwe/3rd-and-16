-- season_averages: league-wide figures used to spot bad data before publishing.
-- Grain: one row per week of one regular season, covering every game up to that week.
-- Reads: plays, team_games. Which plays count is explained in team_games.sql.
-- Plays per game counts every row of play-by-play, kicks and penalties included.
with game_rows as (
    select week, game_id, count(*) as play_rows
    from plays
    where season_type = 'REG'
    group by week, game_id
),
weekly_rows as (
    select week, sum(play_rows) as play_rows, count(*) as games, min(play_rows) as shortest_game
    from game_rows
    group by week
),
weekly_counts as (
    select week, sum(epa_sum) as epa_sum, sum(plays) as plays, sum(yards) as yards,
           sum(yardage_plays) as yardage_plays, sum(completions) as completions,
           sum(throws) as throws, sum(pressures) as pressures,
           -- Dropbacks in games nobody charted have no pressure count to go with them (D-018)
           sum(dropbacks) filter (pressures is not null) as charted_dropbacks
    from team_games
    group by week
)
select week,
       min(shortest_game) over to_date as fewest_plays_in_a_game,
       sum(play_rows) over to_date / sum(games) over to_date as plays_per_game,
       sum(epa_sum) over to_date / sum(plays) over to_date as epa_per_play,
       sum(yards) over to_date / sum(yardage_plays) over to_date as yards_per_play,
       100 * sum(completions) over to_date / sum(throws) over to_date as completion_rate,
       100 * sum(pressures) over to_date / sum(charted_dropbacks) over to_date as pressure_rate
from weekly_rows
join weekly_counts using (week)
window to_date as (order by week)
order by week
