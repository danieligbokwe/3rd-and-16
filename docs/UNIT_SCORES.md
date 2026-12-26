# Unit scores

Our own ratings for each part of a team. They are the site's signature and appear on the home page, team pages, matchup previews and leaderboards.

## The scale

100 is league average and every 15 points is one standard deviation, set within each season. 115 is good, 130 is elite, 85 is poor. There is no fixed top or bottom.

Pressure comes from Pro Football Reference's weekly counts, which are current, so all of these scores work during the season. A few games each season are never charted, and the source shows zeros for them. Those games are left out of pressures, hits and yards before contact, and count in everything else (D-018).

## The scores

| Score | Built from | 2026 data? |
|---|---|---|
| Pass blocking | Pressure, sack and hit rate allowed | Yes |
| Run blocking | Adjusted line yards, stuffed runs, yards before contact | Yes |
| **Offensive line** | Pass and run blocking, in equal halves | Yes |
| Pass rush | Pressure, sack and hit rate created | Yes |
| Run front | Line yards, stuffs and yards before contact allowed | Yes |
| **Defensive front** | Pass rush and run front, in equal halves | Yes |
| **Secondary** | Expected points and 20+ yard plays allowed when the passer was not sacked or hit, and completion rate over expected on every throw | Yes, but weak; see below |
| **Overall defense** | All nine defensive measures | Yes |

Adjusted line yards: losses count 120%, yards 0 to 4 count in full, 5 to 10 count half, and nothing past 10.

Later: quarterback, receivers, running backs, special teams, and individual pass rushers.

## How they are made

1. **Adjust for opponents.** A ridge regression on every game gives each offense and each defense its own rating, with home field included. Sacking a bad line earns less.
2. **Learn the weights.** A second ridge regression learns which measures from weeks 1 to 9 best predict the rest of the season.
3. **Put it on the 100 scale.**

Both steps use regression with regularization, from BA 810 Labs 2 and 4 to 7 and ISLP chapter 6.

## First version, 2026 weeks 1 to 15

Built by `models/unit_scores/`, which gives the same results as the prototype when the uncharted games are counted as zero, as the prototype did. Saved weights: `models/unit_scores/weights/`. Test results: `models/unit_scores/validation.csv`.

| Rank | Offensive line | Pass rush | Defensive front | Secondary | Overall defense |
|---|---|---|---|---|---|
| 1 | Rams 135 | Vikings 146 | Seahawks 133 | Buccaneers 124 | Vikings 130 |
| 2 | Falcons 132 | Seahawks 126 | Vikings 131 | Rams 123 | Seahawks 128 |
| 3 | 49ers 124 | Broncos 123 | Ravens 124 | Vikings 122 | Steelers 118 |

The Rams line comes out first, with 143 for run blocking.

## Does it work?

Trained on past seasons only, tested on 2021 to 2025 (160 team-seasons). The score uses weeks 1 to 9 and is compared with weeks 10 on. 0 means no link and 1 means a perfect link. "Plain stat" is the unadjusted early-season version of the same outcome.

| Score | Link to later results (95% range) | Plain stat | Odd weeks vs even weeks |
|---|---|---|---|
| Pass blocking | 0.47 (0.35 to 0.57) | 0.46 | 0.56 |
| Overall defense | 0.34 (0.22 to 0.46) | 0.31 | 0.50 |
| Pass rush | 0.32 (0.17 to 0.45) | 0.24 | 0.35 |
| Run blocking | 0.32 (0.17 to 0.46) | 0.41 | 0.35 |
| Run front | 0.24 (0.08 to 0.40) | 0.25 | 0.45 |
| Secondary | 0.16 (0.02 to 0.29) | 0.22 | 0.23 |

- **Every score carries some signal, but none clearly beats its plain stat yet.** Pass rush comes closest: its lead has a 95% range of 0.006 to 0.145, too thin to count on with six scores tested. Do not claim that any score beats its plain stat. Today their value is one fair, opponent-adjusted number per unit.
- **Run blocking** did worse than plain rushing success rate. Try adding success rate, or fewer inputs. Its weight on stuffed runs also points the wrong way, probably because stuffs overlap with line yards; fix that before showing what drives the score.
- **Secondary is the weakest.** Pass defense swings a lot from year to year and half to half. Like every score for now, it is labeled "how they have played," not a forecast (D-008).
- Not compared with ESPN or the betting line yet.
- The odd and even check used weights fitted on all seasons, so it is slightly generous.
- The 2026 weights were learned before uncharted games were left out, and weights stay frozen in season. Learning them again would move no score by more than about 1 point.

## Improve in this order

1. Separate the line from the quarterback: add time to throw (`nextgen_stats`, current for 2026) and test seasons when the quarterback changed.
2. Fix run blocking.
3. Blend in last season during weeks 1 to 5, when there is little data.
4. Add charting: blitzes and drops from `ftn_charting` (current, 2022 on). Use coverage type for past seasons only.
5. Rate individual pass rushers from `pfr_advstats`, per snap.

A change ships only if it does better on later seasons. Record the before and after.

## On the site

- Rank, score, weekly trend line, and the measures that pushed it up or down.
- A "how sure are we" note, wider early in the season.
- Matchup previews put units head to head: Rams pass blocking against Vikings pass rush.
- A public method page with the table above, updated each summer.
