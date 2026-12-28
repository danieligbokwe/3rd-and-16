-- box_score_rules: when a line in the nflverse box scores counts on one of the site's boards.
-- Not a table. pipeline/tables.py loads these rules, and player_games and player_seasons use them.
--   threw: a throw or a sack taken.
--   had_ball: a carry or a target, or yards or a touchdown without one, after a teammate's lateral.
create macro threw(attempts, sacks) as attempts > 0 or sacks > 0;
create macro had_ball(chances, yards, touchdowns) as chances > 0 or yards <> 0 or touchdowns > 0;
