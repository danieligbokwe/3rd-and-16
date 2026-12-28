-- player_penalties: the penalties each player has cost their team, by type.
-- Grain: one row per player and type (player_id + type), regular season up to through_week.
-- Reads: plays. Variable: through_week.
--
-- Only penalties that counted. A play names one of them, so the second of two against different
-- players on the same play is missing here. That was 5 of 1,167 players by week 15 of 2026.
select penalty_player_id as player_id,
       penalty_type as type,
       count(*) as penalties,
       coalesce(sum(penalty_yards), 0) as yards
from plays
where penalty = 1
  and penalty_player_id is not null
  and season_type = 'REG'
  and week <= getvariable('through_week')
group by all
order by player_id, penalties desc, yards desc, type
