# Decision log

Choices Daniel approved. Cite the ID in code. Open questions are in section 9 of `PROJECT_BRIEF.md`.

| ID | Date | Area | Decision | Why |
|---|---|---|---|---|
| D-001 | 2026-12-26 | Product | Build an NFL site with as many features as possible | Daniel loves the NFL and does not want the scope limited |
| D-002 | 2026-12-26 | Analytics | Our own unit scores (offensive line, pass rush, defensive front, secondary, defense) run throughout the site | Daniel: these analytics make the project stand out |
| D-003 | 2026-12-26 | Product | The current season is the focus; older seasons stay available as an archive | Daniel: the site is about the current season |
| D-004 | 2026-12-26 | Engineering | Weekly updates and the move to a new season are automatic and reproducible | Daniel: the site should almost update itself |
| D-005 | 2026-12-26 | Product | The site is called 3rd and 16; the name is set only in `site.config.json` | Daniel's pick, replacing an earlier choice of 3rd and Long |
| D-006 | 2026-12-25 | Engineering | The code is public on GitHub under the MIT license | Recruiters can see the work |
| D-007 | 2026-12-25 | Analytics | Unit score method, version 1, as described in `UNIT_SCORES.md`. Pass and run count equally in the offensive line and defensive front (settles P-6) | One fair, opponent-adjusted number per unit |
| D-008 | 2026-12-25 | Analytics | Every unit score is described as how a team has played, not as a forecast (settles P-7) | No score clearly beats its plain stat on later weeks yet |
| D-009 | 2026-12-25 | Engineering | Host the site on Cloudflare's free plan, starting on its free web address | The site and its data sit in one place at $0 a month to start |
| D-010 | 2026-12-25 | Design | The site has a light theme only. Its first colors, leather brown and chalk white, were replaced by D-013 | Daniel does not want dark pages or a green background |
| D-011 | 2026-12-25 | Design | Every team appears in all of its main colors, across the whole site | Daniel: fans know their team by its colors |
| D-012 | 2026-12-25 | Product | The site has a home page and tabs, and every team name opens that team's page with its overall stats. Team pages move up from stage 2 | Daniel: one ranking is a tab, not the site |
| D-013 | 2026-12-26 | Design | The site itself is black, white and gray. Its one color is the yellow first-down line, which marks the average on every chart. Brown and then blue were tried first | Daniel: with this much team color on the page, black lets the teams shine |
| D-014 | 2026-12-26 | Product | The front page is about players: who leads in passing, rushing, receiving and defense. The tabs are Players, Teams, Rankings and Games, in that order | Daniel's layout for the site |
| D-015 | 2026-12-26 | Product | A Games tab lists every game by date, opening on whichever is next on the day you visit. Moves up from stage 3 | Daniel: fans want to know which game is next |
| D-016 | 2026-12-26 | Design | Every team wears the helmet stripe. The Bengals are a brighter orange with a thin black and white stripe, the Broncos a softer orange with a wide navy one. Color guides list the same orange for both, Pantone 1655 C, so the codes alone cannot tell them apart. A pattern of its own for each team was tried and dropped: stripes are easier to read | Daniel: the two do not look the same on TV |
| D-017 | 2026-12-26 | Product | Teams are listed by division in standings order, with the league's tiebreakers | Daniel: sort the teams by how they rank |
| D-018 | 2026-12-26 | Data | A game nobody charted is left out of pressures, hits and yards before contact, and the page names it. It still counts in everything else | The source shows zeros for five week 12 games. Counting them ranked the Bears' defense 24th instead of 16th |
| D-019 | 2026-12-26 | Design | The site gets depth: frosted glass over team colors, soft shadows, rounded cards and pill buttons, on a pale gray page. Still light, and still black with the yellow line. The ranking table keeps its layout | Daniel: the site looked basically black and white, and should feel futuristic |
| D-020 | 2026-12-26 | Design | A player's page shows a free photo (Creative Commons or public domain) with the photographer's name and the license. It is cropped, never altered. A photo in an old team's uniform or gear is not used. Playful ones come first: a pose, a celebration, a dance. Without a fitting photo, the big jersey number stays | Daniel: the site is for enthusiasts, so pictures need not be serious. A suit is fine, an old team is not. The league owns its headshots |
| D-021 | 2026-12-26 | Design | A player's page shows their nickname, small and in quotes after the first name. Each one has a source, kept in `web/content/nicknames.json`: the player, the team, the league or the press. One the player has dropped or dislikes is left out. A player without a nickname gets nothing | Daniel: Purdy is Mister Irrelevant and Gibbs is Sonic, so say it somewhere small |
| D-022 | 2026-12-26 | Design | The logo is the name drawn as one piece: a helmet whose facemask is the 3, with a yellow visor. The helmet alone is the browser tab and phone icon. After a rename the header shows plain type until there is a new drawing | Daniel's pick of three. The football with the name beside it looked too regular |
| D-023 | 2026-12-26 | Design | The top of a player's page has two halves. The whole photo, uncut, stands on one side of the helmet stripe, and the words stand on a plain shade of the team color on the other, with nothing behind them. A photo must be clean and clear, taken from the front or nearly so, and show the team's current uniform or colors | Daniel: the art behind the text got in the way, and the photo should be seen whole |
| D-024 | 2026-12-26 | Design | The logo of D-022 is redrawn: the same helmet with the 3 as its facemask, now with a modern shell, vents, light on the edges and bolder lettering | Daniel: today's helmets look sharper than the first drawing. Approved from three new versions |
| D-025 | 2026-12-26 | Design | Players' photos also appear small wherever players are listed, and one page shows every photo we have, by team, with its photographer and license | Daniel: keep improving the site as new photos come in, and a page with all the photos is good for everybody |
| D-026 | 2026-12-26 | Product | Everyone who has played a snap on offense or defense this season has a page, not only the players on a leaderboard. Linemen and kickers follow once we have numbers of their own for them. Leaderboards, ranks and comparisons keep their minimums, and a page below one says so | Daniel: Shedeur Sanders was nowhere to be found. The old rule also hid Lamar Jackson, Jalen Hurts and Micah Parsons |
| D-027 | 2026-12-26 | Product | A search button in the header finds any player or team by name, nickname or abbreviation | Daniel: there should be a search button |

Next for the scores: improve run blocking.
