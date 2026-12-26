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
| D-010 | 2026-12-25 | Design | The site has a light theme only, in football leather brown and chalk white | Daniel does not want dark pages or a green background |
| D-011 | 2026-12-25 | Design | Every team appears in all of its main colors, across the whole site | Daniel: fans know their team by its colors |
| D-012 | 2026-12-25 | Product | The site has a home page and tabs, and every team name opens that team's page with its overall stats. Team pages move up from stage 2 | Daniel: one ranking is a tab, not the site |
| D-018 | 2026-12-26 | Data | A game nobody charted is left out of pressures, hits and yards before contact, and the page names it. It still counts in everything else | The source shows zeros for five week 12 games. Counting them ranked the Bears' defense 24th instead of 16th |

D-013 to D-017 come with the next pull request. Next for the scores: improve run blocking.
