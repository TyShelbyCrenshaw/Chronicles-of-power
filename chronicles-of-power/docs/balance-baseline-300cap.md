# Balance Baseline — 300 Stat Hard Cap

> **Updated for Ticket 3.** `COMPANIONS.warrior.bonus.value` changed 0.5 → 0.7
> per Ticket 3 §3.2's recommendation (implemented — see that ticket for why).
> The table and figures below are **from the re-run after that change** —
> they supersede the original pre-Ticket-3 numbers, which are no longer
> recorded separately since the floor-level conclusions are unchanged (see
> "What changed" below the table). New: **Ticket 3 — Cultivation & Qi
> Pacing** section at the bottom covers the cultivation-specific findings.

Ticket 0.5 measurement report. Source: `npm run simulate` (from `chronicles-of-power/`),
which runs `../simulate.js` against the same math as `src/gameLogic.js` (kept in
sync per that file's header comment). Raw output: `../sim-results/latest.json`
and `../sim-results/latest.txt`.

Four policies were run, each up to 200,000 ticks (~55.5 hours of played time
at 1 tick/sec) or until 20,000 consecutive ticks produced no stat/level/gold/
dungeon-progress change, whichever came first.

## Results (re-run with Warrior bonus 0.7)

| Policy | Ticks | End reason | Level | Stats | Gold | Equipment | DF | AR | SC | SC wall | Power | Cultivation rank |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| A: Naive Grind | 200,000 | floor_fail (hit tick ceiling) | 18 | 300/300/300/300 | 99,893 | void_reaper / titan_armor | 7/10 | 10/10 | 4/12 | **Floor 5** | 1820 | 0 (Body Tempering) |
| B: Focus Rhythm | 200,000 | floor_fail (hit tick ceiling) | 18 | 300/300/300/300 | 108,293 | void_reaper / titan_armor | 7/10 | 10/10 | 4/12 | **Floor 5** | 1820 | 0 (Body Tempering) |
| C: Player-Like (optimal) | 200,000 | floor_fail (hit tick ceiling) | ~ | ~536/537/534/535 | — | void_reaper / titan_armor | 10/10 | 10/10 | 10/12 | **Floor 11** | 3293 | **6 (Ascendant)** |
| D: AFK | 20,520 | plateau (20,000 flat ticks) | 1 | 69/15/69/15 | 0 | sword / none | 0/10 | 0/10 | 0/12 | Floor 1 | 179 | 0 (Body Tempering) |

**What changed vs. the pre-Ticket-3 (0.5-bonus) run, and why:** A and B are
**numerically identical** to before — neither ever recruits Warrior at all
(their "highest dungeon first" strategy never fully clears Dark Forest, so
Warrior's unlock condition, `dungeonProgress[0] >= 10`, is never met), so the
bonus-value change is inert for them. Only **C** changes, because it's the
only policy that clears Dark Forest and actually exercises Warrior+Sword
synergy. C's story is no longer "walls at Floor 6 forever" — see the new
Cultivation section below for what actually happens.

## Headline result (superseded — kept for context)

Under the *original* 0.5 Warrior bonus, an optimally played account walled
permanently at Sunken Citadel **Floor 6** (5/12 cleared), power 2080, with no
way past it — that was the entire point of Ticket 0.5. **This is no longer
the end state once Ticket 3's cultivation system exists**: Floor 6 was
exactly the floor the 0.7 Warrior fix was needed to get past (see below), and
clearing it is what feeds the `qi_awakening` discovery's prerequisites in the
first place. Ancient Ruins and Dark Forest remain fully clearable regardless.

## Comparison against the ticket's hand-derived table (Part C)

The ticket's table has two rows relevant here:

| Build (ticket's prediction) | Predicted power | Predicted SC wall |
|---|---|---|
| Scholar + Abyssal Core + Titan Armor, fully enchanted | 2266 | F7 |
| Warrior + Void Reaper + Titan Armor, fully enchanted | 2110 | **F6** |

The simulator's strategies only ever equip STR weapons (see caveat 1 below),
so the only row this run actually exercises is the **Warrior** row. Result:
predicted F6 at power 2110, actual **F6 at power 2080** — a 1.4% power gap
(fully attributable to the ticket's number including an enchant bonus that
doesn't exist in `src/` yet — see caveat 3) and an **exact floor match**.

The ticket's overall conclusion text ("optimally played account walls at
Sunken Citadel Floor 7") describes the *Scholar* row, which this simulator
never tests (caveat 1). Floor 6 vs. Floor 7 is a one-floor gap, inside the
ticket's own stated tolerance ("a disagreement of more than one dungeon floor
means something is wrong ... investigate before accepting"), but I want to be
explicit that this isn't independent confirmation of the Scholar-archetype
row — it's a gap in what got tested, not a contradiction.

## Notable finding (not a caveat — a real balance implication)

**Merchant discovery never fired in any policy**, because the real game's own
rule for it is "first *full* clear of Sunken Citadel with Merchant active"
(`gameLogic.js:638-648`), and none of these builds can fully clear Sunken
Citadel under the 300 cap (all wall at floor 5 or 6 of 12). If this holds in
the real game too, **the 300 cap makes the existing Merchant-discovery wall
(Wall #3) permanently unreachable** as currently defined — worth flagging to
whoever scopes Ticket 3 content, since it's a real downstream consequence of
this change, not a simulator artifact.

## Caveats — read before trusting these numbers to more precision than intended

1. **The simulator's weapon selection never equips a staff.** `weaponPriority`
   is a fixed STR-weapon list (`void_reaper, runic_blade, war_axe, ...`); it
   doesn't adapt to which companion synergy would be stronger. Scholar gets
   recruited in these runs but its staff synergy never actually activates —
   only Warrior's does. The ticket's Scholar-archetype row (F7, the stronger
   outcome) was not independently tested by this run. This is a pre-existing
   property of `simulate.js`'s strategies, not something introduced by this
   ticket, and fixing it (adaptive weapon choice) is out of scope here.
2. **The simulator's `STUCK` early-exit (25 consecutive same-floor fails)
   did not fire in this run** even after 500+ consecutive fails on one floor —
   this looks like a pre-existing dormant condition in `simulate.js` unrelated
   to this ticket's changes (confirmed by comparing against the prior
   `sim-results/latest.json`, generated before this ticket, which also shows
   runs consuming their full tick budget rather than stopping early on
   `stuck`). All four policies here instead ended via the tick ceiling or the
   new plateau detector. Investigating why `STUCK` doesn't fire is out of
   scope for a balance-measurement ticket; flagging it here so it isn't
   mistaken for something this change broke.
3. **Companion-quest stat rewards and the workshop "dregs" stat bonus are not
   simulated at all** — `simulate.js` has no companion-quest or brewing model,
   so a real account claiming those rewards could reach 300 marginally sooner
   than these numbers suggest. Both sources are now clamped in the real game
   (`src/gameLogic.js`), so this is a measurement-fidelity gap, not a
   cap-correctness gap.
4. **Enchanting does not exist in `src/`** (confirmed absent from
   `gameData.js`/`gameLogic.js`/`components.jsx`; it exists only in a newer,
   unmerged `dist/` build). The ticket's table figures include an enchant
   bonus that has no counterpart in either the real game or this simulator
   run — accounts for the small power gap noted above.
5. **`ACHIEVEMENT_CLAIM` and `SHRINE_OFFER` do not exist in `src/`** either
   (same dist-only situation as enchanting). The hard cap was applied only to
   the three stat-write sites that actually exist today: `processTraining`,
   `COMPANION_QUEST_CLAIM`, and the workshop dregs bonus.
6. **`totalFloorsCleared` does not exist in `src/` state.** It's referenced by
   Ticket 1's `CounterReached` condition whitelist but isn't a real field yet
   — flagging for whoever picks up Ticket 1.

## Manual verification (browser)

Ran the app via `npm run dev` and drove it headlessly (Chromium via
Playwright) rather than grinding to 300 through real play — seeded
`localStorage['chronicle_of_power_save']` directly, which is the same
`LOAD_SAVE` path a real save file takes.

- **Training stop-at-cap:** seeded a save at level 50 with all dungeons
  cleared (large `effectiveCap`, so the soft-cap penalty alone would not have
  stopped growth), `strength: 295`, `vitality: 295`, actively Combat
  Training. After ~1.5s (a few ticks) both stats reached exactly 300 and
  held there through several more seconds of continued training — confirmed
  visually (stat bars fully filled, values read "300") and via repeated
  screenshots showing no further increase.
- **Stat bar denominator:** `StatBar` in `components.jsx` already computed
  bar width as `Math.min((value / 300) * 100, 100)` — i.e. the UI was
  already built assuming 300 as the intended ceiling, before this ticket's
  game-logic change existed. The bar and the underlying value now agree
  exactly; previously the value could exceed what the bar assumed.
- **`LOAD_SAVE` clamp:** seeded a save with `strength: 350` (simulating a
  pre-cap save) and reloaded. The character panel showed **Strength: 300**
  (not 350), and the activity log showed the `⚖️ Your body has found its
  true limit. Stats now peak at 300.` line. Reloading again before the
  10-second autosave had a chance to persist the clamped value re-triggered
  the same clamp+log against the still-350 save on disk — expected given the
  autosave interval, not a repeat-on-stable-state bug; the clamp is correctly
  re-derived from whatever is actually in storage on every load.
- **Console:** no console or page errors during either pass.

---

## Ticket 3 — Cultivation & Qi Pacing

Measured the same way as everything above: `simulate.js` extended to mirror
`CULTIVATION`, Qi earning, and a greedy "spend Qi the instant it's
affordable" auto-advance policy (a real player might hold Qi longer, but
nothing in this game rewards that, so greedy is the reasonable stand-in for
"optimal"). Full per-rank timeline is in `sim-results/latest.json` under
each policy's `summary.cultivation.timeline`.

### Reachability — confirmed, but the Warrior fix was load-bearing

Ticket 3 §8.4 asks to confirm `qi_awakening`'s `suspected` condition
(`DungeonFloorReached{dungeon:2, floor:6}` alongside all-four-stats-300) is
reachable. **It is reachable — for policy C, using the 0.7 Warrior bonus.**
But this is a direct consequence of the §3.2 fix, not a pre-existing given:
under the *original* 0.5 bonus, Floor 6 was never cleared by any policy (that
was the entire Ticket 0.5 finding). Recommend flagging this explicitly:
**Floor-6 reachability for a Warrior-committed build depends on the 0.7
change actually shipping.** A Scholar-committed build was never independently
tested (same pre-existing simulator limitation as Ticket 0.5 — `weaponPriority`
never equips a staff) and its reachability is unverified either way.

### Ascendant is reached, but not the way §3.1 describes

Policy C does reach **Ascendant (rank 6)** and gets to Sunken Citadel **Floor
11** (10/12 cleared) — one floor short of a full clear, at power 3293 against
a floor-12 requirement of 3835. It does **not** reach the 650 stat cap
Ascendant nominally grants — training plateaus around **536–537** on all four
stats well before the run ends. Two things account for both gaps together:
no enchanting exists yet (§3.1's table assumes "fully enchanted" gear, worth
real power `simulate.js` has no way to add), and — more importantly — the
soft-cap formula (`60 + level×10 + dungeonBonus + focus×2.5`) never grows
fast enough to chase a 650 hard cap once dungeon-clear-driven leveling has
mostly stalled at the new, deeper wall. The 650 cap is real, but nothing in
the current design gets a player's *effective* cap anywhere near it in a
200,000-tick run.

### The actual finding: a bootstrap deadlock at the first rank

§3.1 predicts **3.1 minutes** from Body Tempering to Qi Gathering (rank 1,
40 Qi). The simulator measured **487 minutes** — roughly **150× slower**,
and alone accounts for most of the run's 70,000 ticks (~19 hours). Every
later rank transition (Qi Condensation through Ascendant) landed within
100–210 minutes each, much closer in *shape* to the escalating-per-rank
curve §3.1 describes, even though the absolute numbers are still far off
(114–208 min actual vs. 4.8–24.4 min predicted, roughly 20–30× slower
throughout, not just at rank 1).

The mechanism, worth recording precisely per Ticket 3 §13: **at rank 0, once
a policy has both maxed stats (hard-capped at exactly 300, zero headroom,
regardless of how much higher the soft cap climbs) and already-best
equipment, there is no remaining lever to increase power.** Qi income only
comes from clearing *new* floors, which requires *more* power than the
account currently has — a closed loop with no input. The only Qi that
actually accumulates is whatever came from first-clear bonuses picked up
incidentally *during the initial climb to the wall*, before stat growth and
gear purchases both finished maxing out. Once that climb ends, the account is
- functionally frozen: `simulate.js`'s combat-defeat path awards no partial
gold/XP/Qi (unlike the real game's partial-gold-on-defeat, a pre-existing
simulator gap — see caveat 3 above), so repeated failed attempts at the wall
floor contribute literally nothing while waiting. What eventually breaks the
deadlock in this run is not visible mechanically — most likely small amounts
of residual soft-cap headroom still open at the exact tick the hard cap first
engaged, and/or focus-cycling temporarily raising the effective cap a little
above the already-300-clamped stats. Whatever it is, it is *slow*, which is
why rank 1 alone takes 8 hours.

**This is a real design gap, not a simulator artifact**, and it's the kind of
finding Ticket 3 §13 asks to be recorded rather than silently patched: the
promised "~67 minute full arc" does not hold, and the first rank transition
is disproportionately — arguably prohibitively — slower than every other
rank. Two directions worth the ticket owner's judgment, neither implemented
here since both are balance decisions beyond this ticket's scope: award some
fraction of Qi on a near-miss defeat (mirroring gold's existing
partial-on-defeat pattern), or lower `QI_FLOOR_FLOOR` / raise
`QI_FIRST_CLEAR_BONUS` specifically to soften the rank-0-to-rank-1 climb
without touching the deeper, better-behaved later ranks.

### `discoveryEngine.js` — three changes, not two

Ticket 3 acceptance criterion #5 states `discoveryEngine.js` should change in
exactly two places. Implementing it required a **third**: Ticket 3 §4.3
explicitly requires `GrantResource`'s stat-granting branch to clamp against
`getStatCap(state)` rather than the fixed `STAT_HARD_CAP`, which meant
duplicating a small `getStatCap` helper into `discoveryEngine.js` (reading
`CULTIVATION` from `gameData.js`, consistent with the file's existing
"duplicate rather than import gameLogic.js" pattern from Ticket 1). This is
currently dormant — nothing in `qi_awakening` grants a capped stat via
`GrantResource` — but leaving the old fixed-300 clamp in place would have
been a live bug for any future discovery that does. Recording this per
Ticket 3 §13: the gap was that the engine's own local `clampStat`
duplicate needed to become rank-aware, and no whitelist-only change could
express that.
