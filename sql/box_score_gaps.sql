-- box_score_gaps: totals where the player files and the plays disagree about the same game.
-- Grain: one row per game, team and stat that does not match. No rows means they all agree.
-- Reads: player_games, plays. Variable: through_week.
--
-- nflverse makes both from the same play-by-play but not at the same moment, so a gap means that
-- one of them is out of date. Every total below matched in all 4,702 team games from 2018 to
-- week 15 of 2026, with two allowances:
--   receiving_yards is compared with passing yards, because the plays name only the first receiver
--     when the ball is lateraled. It may be 1 off: in a 2022 game, the source has a catch a yard
--     shorter than the throw.
--   defense_sacks may be up to 2 short, because a sack can be credited to a team and to no player.
--     That happened 79 times, never twice in a game.
-- Tackles, hits and passes defended are not here: the plays table does not say who made them.
with official_plays as (
    -- Two-point tries count for expected points but not in official totals
    select *
    from plays
    where season_type = 'REG' and week <= getvariable('through_week') and two_point_attempt = 0
),
offense as (
    select game_id, posteam as team,
           sum(pass_attempt - sack) as passing_attempts,
           sum(complete_pass) as passing_completions,
           sum(passing_yards) as passing_yards,
           sum(pass_touchdown) as passing_touchdowns,
           sum(interception) as passing_interceptions,
           sum(sack) as passing_sacks_taken,
           sum(rush_attempt) as rushing_carries,
           sum(coalesce(rushing_yards, 0) + coalesce(lateral_rushing_yards, 0)) as rushing_yards,
           sum(rush_touchdown) as rushing_touchdowns,
           count(receiver_player_id) as receiving_targets,
           sum(complete_pass) as receiving_catches,
           sum(passing_yards) as receiving_yards,
           sum(pass_touchdown) as receiving_touchdowns
    from official_plays
    where posteam is not null
    group by all
),
defense as (
    select game_id, defteam as team,
           sum(sack) as defense_sacks,
           sum(interception) as defense_interceptions
    from official_plays
    where defteam is not null
    group by all
),
players as (
    select game_id, team,
           sum(passing_attempts) as passing_attempts,
           sum(passing_completions) as passing_completions,
           sum(passing_yards) as passing_yards,
           sum(passing_touchdowns) as passing_touchdowns,
           sum(passing_interceptions) as passing_interceptions,
           sum(passing_sacks_taken) as passing_sacks_taken,
           sum(rushing_carries) as rushing_carries,
           sum(rushing_yards) as rushing_yards,
           sum(rushing_touchdowns) as rushing_touchdowns,
           sum(receiving_targets) as receiving_targets,
           sum(receiving_catches) as receiving_catches,
           sum(receiving_yards) as receiving_yards,
           sum(receiving_touchdowns) as receiving_touchdowns,
           sum(defense_sacks) as defense_sacks,
           sum(defense_interceptions) as defense_interceptions
    from player_games
    group by all
),
-- One row per stat, so that each pair of totals sits side by side
from_plays as (
    unpivot (select * from offense full join defense using (game_id, team))
    on columns(* exclude (game_id, team))::double into name stat value total
),
from_players as (
    unpivot players
    on columns(* exclude (game_id, team))::double into name stat value total
)
select game_id, team, stat,
       -- Nothing to add up means 0, such as the passing yards of a team with no completion
       coalesce(from_players.total, 0) as player_total,
       coalesce(from_plays.total, 0) as play_total
from from_players
full join from_plays using (game_id, team, stat)
where not case stat
    when 'receiving_yards' then abs(player_total - play_total) <= 1
    when 'defense_sacks' then player_total between play_total - 2 and play_total
    else player_total = play_total end
order by game_id, team, stat
