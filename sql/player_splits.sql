-- player_splits: each player's season so far, cut up by situation.
-- Grain: one row per player, board and split (player_id + board + split).
-- Reads: player_plays, player_games.
--
-- The splits come in five groups. Each of the first four adds up to the season in player_stats:
--   home, away
--   first_down, second_down, third_fourth_down
--   ahead, level, behind: the score before the play
--   first_half, second_half: overtime is in the second
--   red_zone: from the opponent's 20-yard line or closer
-- Columns mean the same as in player_stats. Two-point tries have no down, so their expected points
-- are only in the other groups. A split with nothing but tries has no row.
--   rushing_runs: how many runs rushing_epa_per_carry is about, so without kneel-downs.
--
-- A few times a season the ball is lateraled more than once on a play. The plays name only the
-- first and the last player to have it, while box scores count everyone's yards. The difference
-- is added here on that play, without a target or a catch.
with plays_total as (
    select player_id, game_id, sum(receiving_yards) as yards
    from player_plays
    group by all
),
missing_yards as (
    select player_games.player_id, game_id, receiving_yards - coalesce(yards, 0) as receiving_yards
    from player_games
    left join plays_total using (player_id, game_id)
    where receiving_yards <> coalesce(yards, 0)
),
lateraled as (
    -- Where the receivers' yards are not the passer's. The last one, if a game ever has two.
    select game_id, max(play_id) as play_id
    from (
        select game_id, play_id
        from player_plays
        group by all
        having sum(passing_yards) <> sum(receiving_yards)
    )
    group by game_id
),
every_play as (
    from player_plays
    union all by name
    select missing_yards.player_id, 'receiving' as board, game_id, play_id,
           home, down, qtr, yardline_100, score_differential,
           0 as receiving_targets, 0 as receiving_catches, 0 as receiving_touchdowns,
           missing_yards.receiving_yards
    from missing_yards
    join lateraled using (game_id)
    join player_plays as throws using (game_id, play_id)
    where throws.board = 'passing'
),
by_split as (
    select *,
           unnest([
               if(home, 'home', 'away'),
               case when down = 1 then 'first_down'
                    when down = 2 then 'second_down'
                    when down >= 3 then 'third_fourth_down' end,
               case when score_differential > 0 then 'ahead'
                    when score_differential = 0 then 'level'
                    when score_differential < 0 then 'behind' end,
               if(qtr <= 2, 'first_half', 'second_half'),
               if(yardline_100 <= 20, 'red_zone', null)
           ]) as split
    from every_play
)
select player_id, board, split,

       sum(passing_attempts) as passing_attempts,
       sum(passing_completions) as passing_completions,
       sum(passing_yards) as passing_yards,
       sum(passing_touchdowns) as passing_touchdowns,
       sum(passing_interceptions) as passing_interceptions,
       sum(passing_sacks_taken) as passing_sacks_taken,
       avg(passing_epa) as passing_epa_per_play,

       sum(rushing_carries) as rushing_carries,
       sum(rushing_yards) as rushing_yards,
       sum(rushing_touchdowns) as rushing_touchdowns,
       avg(rushing_epa) as rushing_epa_per_carry,
       count(rushing_epa) as rushing_runs,

       sum(receiving_targets) as receiving_targets,
       sum(receiving_catches) as receiving_catches,
       sum(receiving_yards) as receiving_yards,
       sum(receiving_touchdowns) as receiving_touchdowns,
       avg(receiving_epa) as receiving_epa_per_target
from by_split
where split is not null
group by all
having count(passing_attempts) + count(rushing_carries) + count(receiving_targets) > 0
order by player_id, board, split
