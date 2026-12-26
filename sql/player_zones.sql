-- player_zones: where each player's throws, targets and runs went, and where the league's did.
-- Grain: one row per player, board and place (player_id + board + depth + side, or + lane). The
--   league's own rows have no player_id. A place with no plays has no row.
-- Reads: player_plays.
--
-- depth is how far the ball flew past the line of scrimmage: behind (under 0), short (0 to 9),
--   medium (10 to 19) or deep (20 and more). side is left, middle or right as the offense sees it.
-- lane is where a run went: left_end to right_end. Kneels have none.
-- Only plays with a place in the source count, and share is out of those. Spikes have none, nor do
-- runs after a fumbled snap. Sacks and two-point tries are left out too.
-- yards are the player's own: a passer has all the yards of a throw, a receiver those up to a
-- lateral. Columns that make no sense for a board are blank.
with placed as (
    select player_id, board, depth, side, lane,
           coalesce(passing_completions, receiving_catches) as completions,
           coalesce(passing_yards, receiving_yards, rushing_yards) as yards,
           coalesce(passing_touchdowns, receiving_touchdowns, rushing_touchdowns) as touchdowns,
           coalesce(passing_interceptions, receiving_interceptions) as interceptions,
           coalesce(passing_epa, receiving_epa, rushing_epa) as epa
    from player_plays
    where coalesce(passing_attempts, receiving_targets, rushing_carries) = 1
      and ((depth is not null and side is not null) or lane is not null)
)
select player_id, board, depth, side, lane,
       count(*) as plays,
       100 * count(*) / sum(count(*)) over (partition by player_id, board) as share,
       sum(completions) as completions,
       100 * avg(completions) as completion_rate,
       sum(yards) as yards,
       if(board = 'rushing', avg(yards), null) as yards_per_carry,
       sum(touchdowns) as touchdowns,
       sum(interceptions) as interceptions,
       avg(epa) as epa
from placed
group by grouping sets ((player_id, board, depth, side, lane), (board, depth, side, lane))
order by player_id, board, depth, side, lane
