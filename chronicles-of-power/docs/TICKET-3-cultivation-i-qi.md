# Ticket 3 — Cultivation I: Body Tempering → Qi Gathering

**Epic:** Hidden Discovery & Breakthrough Framework
**Depends on:** Ticket 0.5, Ticket 1, and Ticket 2 — all three must be merged first.
**Type:** Gameplay content. First real feature built on the discovery framework.

---

## 1. Summary

Ticket 0.5 capped the four primary stats at 300 and established that an
optimally-played account walls at **Sunken Citadel Floor 7**, having cleared 6 of
12 floors. That wall is the hole this ticket fills.

Introduce **Qi**: a second progression currency, earned only from deep dungeon
content, spent on permanent **cultivation ranks** that raise the stat hard cap.
The player discovers Qi rather than being handed it — the discovery is gated
behind hitting the Floor 7 wall with a fully tempered body, and surfaced through
the framework from Tickets 1 and 2.

Gold buys temporary power (gear). Qi buys permanent power (ceiling). Gold
eventually becomes plentiful; Qi never loses value.

---

## 2. Naming decision (settled — do not revisit)

- **Qi** is the resource. Singular, uncountable. Never "Qis," never "Essence."
- **Cultivation ranks** are the progression ladder.
- **Body Tempering** is rank 0 — the state of having maxed the physical body.
  It is achieved, not purchased.
- **Essence** is reserved for a future ticket's *elemental* variants (Ember
  Essence, Frost Essence, Void Essence) earned per-dungeon-type. Do not use the
  word Essence anywhere in this ticket's code, data, or copy.

---

## 3. The rank ladder

Add to `src/gameData.js`:

```js
export const CULTIVATION = {
  // Rank 0 is the entry state and cannot be purchased. Ranks 1+ cost Qi.
  RANKS: [
    { id: 'body_tempering',  name: 'Body Tempering',  statCap: 300, qiCost:    0 },
    { id: 'qi_gathering',    name: 'Qi Gathering',    statCap: 350, qiCost:   40 },
    { id: 'qi_condensation', name: 'Qi Condensation', statCap: 400, qiCost:   90 },
    { id: 'foundation',      name: 'Foundation',      statCap: 450, qiCost:  180 },
    { id: 'core_formation',  name: 'Core Formation',  statCap: 500, qiCost:  340 },
    { id: 'nascent_soul',    name: 'Nascent Soul',    statCap: 575, qiCost:  620 },
    { id: 'ascendant',       name: 'Ascendant',       statCap: 650, qiCost: 1100 },
  ],

  // Qi awarded per Sunken Citadel floor clear: max(0, floor1Based - QI_FLOOR_FLOOR).
  // Floors 1-3 award nothing; the resource comes from depth, not volume.
  QI_FLOOR_FLOOR: 3,

  // Which dungeon index awards Qi. Only the Sunken Citadel in this ticket.
  QI_DUNGEON: 2,

  // One-time bonus the first time each SC floor is cleared at or beyond the
  // qi-awarding depth. Rewards exploration over farming.
  QI_FIRST_CLEAR_BONUS: 5,
};
```

### 3.1 Verified pacing

Computed against the live `DUNGEONS[2].monsterHP` table and
`battleSuccess = power >= monsterHP * 0.65`, for the strongest build
(Scholar synergy + Abyssal Core + Titan Armor, fully enchanted):

| Rank | Stat cap | Qi cost | Max power | Deepest SC floor | Qi per run | Minutes to next rank |
|---|---|---|---|---|---|---|
| Body Tempering | 300 | — | 2266 | 6 | 6 | 3.1 |
| Qi Gathering | 350 | 40 | 2506 | 7 | 10 | 4.8 |
| Qi Condensation | 400 | 90 | 2746 | 8 | 15 | 7.2 |
| Foundation | 450 | 180 | 2986 | 9 | 21 | 10.8 |
| Core Formation | 500 | 340 | 3226 | 10 | 28 | 16.2 |
| Nascent Soul | 575 | 620 | 3586 | 11 | 36 | 24.4 |
| Ascendant | 650 | 1100 | 3946 | **12 — full clear** | 45 | — |

Each rank opens exactly one more floor. Total arc is roughly 67 minutes of active
dungeon running, escalating from 3 to 24 minutes per rank. Ascendant is the first
rank at which the Sunken Citadel can be fully cleared.

**Do not retune these numbers without re-running the Ticket 0.5 simulator.** They
were derived from the live data tables, not estimated.

### 3.2 Known asymmetry — decide before implementing

The Scholar synergy multiplier is `0.8`; the Warrior's is `0.5`. At the Ascendant
cap of 650:

- Scholar build reaches **3946** power — clears Floor 12 (needs 3835). ✅
- Warrior build reaches **3685** power — walls at Floor 11. ❌

A Warrior-committed player cannot complete the Sunken Citadel at maximum
cultivation. Ticket 0.5 flagged this asymmetry and deferred it. It must be
resolved here, because this ticket is what makes it player-visible.

**Recommended fix:** raise `COMPANIONS.warrior.bonus.value` from `0.5` to `0.7`.
This puts the Warrior build at 3859 power at Ascendant, clearing Floor 12 with a
comparable margin to the Scholar's. It is a one-value change in `gameData.js`.

Implement the recommendation unless the ticket owner directs otherwise. Either
way, **re-run the Ticket 0.5 simulator afterward** and update
`docs/balance-baseline-300cap.md` — the Warrior policy's terminal state changes.

---

## 4. Making the stat cap dynamic

Ticket 0.5 shipped a fixed `STAT_HARD_CAP = 300` and a `clampStat(value)`. That
signature must now become state-dependent.

### 4.1 In `gameData.js`

Keep `STAT_HARD_CAP = 300` exported. It is now the **rank 0** value and the
fallback for any state missing cultivation data. Do not delete it; other code and
the Ticket 0.5 docs reference it.

### 4.2 In `gameLogic.js`

```js
/**
 * The player's current primary-stat ceiling, derived from cultivation rank.
 * Falls back to STAT_HARD_CAP for any state predating this ticket.
 */
export function getStatCap(state) {
  const rankIndex = state.cultivation?.rank ?? 0;
  return CULTIVATION.RANKS[rankIndex]?.statCap ?? STAT_HARD_CAP;
}

/**
 * Clamp a primary stat to [0, cap]. Pure.
 */
export function clampStat(value, cap = STAT_HARD_CAP) {
  if (!Number.isFinite(value)) return 0;
  return Math.min(cap, Math.max(0, value));
}
```

The default parameter preserves the old one-argument behaviour, so any call site
missed in the sweep degrades to the rank-0 cap rather than throwing or going
uncapped. That is the safe failure direction.

### 4.3 Update every call site

Every `clampStat(x)` introduced by Ticket 0.5 becomes
`clampStat(x, getStatCap(state))`. The PR description must list them, and the
list must match Ticket 0.5's PR list exactly. Any divergence means a site was
added or missed since — investigate before merging.

This includes the `GrantResource` action handler in `discoveryEngine.js`, which
Ticket 1 §7.2 requires to route stat grants through `clampStat`.

### 4.4 Do not clamp downward on rank-up

Raising a rank raises the cap. Stats never need adjusting upward, and there is no
mechanism to lower a rank. Do not write rank-down handling.

---

## 5. State

Add exactly one new top-level key to `initialState`:

```js
cultivation: {
  // Index into CULTIVATION.RANKS. 0 = Body Tempering.
  rank: 0,

  // Unspent Qi.
  qi: 0,

  // Lifetime Qi earned, for the run log and future achievements. Never decreases.
  totalQiEarned: 0,

  // SC floor indices (1-based) whose first-clear bonus has been paid.
  qiFirstClears: [],

  // True once the player has seen the Qi reveal. Gates the Cultivation tab.
  cultivationUnlocked: false,
},
```

Additive only — `LOAD_SAVE`'s `{ ...initialState, ...saveData }` handles old saves
with no migration code, exactly as in Ticket 1.

Do not modify `discoveryEngine`, `discoveries`, or any existing field's shape.

---

## 6. Earning Qi

In `processDungeon` in `gameLogic.js`, inside the existing `battleSuccess` branch,
after the gold and XP awards and alongside the existing companion-quest counter
updates:

```js
if (state.currentDungeon === CULTIVATION.QI_DUNGEON) {
  const floor1 = floor + 1;
  const base = Math.max(0, floor1 - CULTIVATION.QI_FLOOR_FLOOR);
  if (base > 0) {
    const isFirst = !(state.qiFirstClears ?? []).includes(floor1);
    const gain = base + (isFirst ? CULTIVATION.QI_FIRST_CLEAR_BONUS : 0);
    // ... add gain to cultivation.qi and cultivation.totalQiEarned,
    //     append floor1 to qiFirstClears when isFirst
  }
}
```

Rules:

- Qi is awarded **only** on a successful floor clear. A defeat awards none, not
  even a partial. Gold and XP already have partial-on-defeat rewards; Qi
  deliberately does not. The resource must feel earned.
- Qi is **not** multiplied by `getGoldMultiplier`. The Merchant and Midas Tincture
  affect gold only. Qi has no multipliers in this ticket.
- Award Qi silently. Do not add a per-floor `activityLog` line — at 45 Qi per run
  across 12 floors it would drown the log. The Cultivation tab shows the balance.
- Append one `runLog` entry per award:
  `{ e: 'qi_gain', t: state.tick, fl: floor1, amt: gain, first: isFirst }`.
  The Ticket 0.5 simulator needs this to measure the economy.

---

## 7. Spending Qi

One new reducer action:

```js
case 'CULTIVATION_ADVANCE': {
  // Advance exactly one rank. No arguments — the next rank is always
  // rank + 1. Reject if already at max rank or if qi < next rank's cost.
}
```

Behaviour:

1. Reject silently (return `state` unchanged) if `rank + 1 >= CULTIVATION.RANKS.length`.
2. Reject silently if `cultivation.qi < RANKS[rank + 1].qiCost`.
3. Otherwise: deduct the cost, increment `rank`, and prepend two `activityLog`
   lines — the flavor line from §9's table, then the mechanical line:
   `⛰️ Breakthrough: {rankName}. Your limits expand to {statCap}.`
4. Append `{ e: 'cultivation_advance', t: state.tick, rank: newRank, qiSpent }`
   to `runLog`.

The action takes no target rank. Ranks are strictly sequential and there is no
skipping. Passing a target would create a validation surface for no benefit.

Do not refund Qi. Do not implement rank-down.

---

## 8. Discovery definitions

This is the payload of the ticket and the test of whether Ticket 1 succeeded.

### 8.1 Delete the dev example

Remove `dev_example_discovery` entirely from `src/discoveryData.js`. Ticket 1
§5.5 normalization prunes its orphaned save entry automatically — no migration
code needed. Verify that pruning actually happens on a save that has it.

Remove its `dev_example_hint` entry from `EFFECT_REGISTRY` in
`src/discoveryPresentation.js`.

### 8.2 The permitted engine touch

Ticket 1 whitelisted `GrantResource` to `gold`, `xp`, and the four stats. Qi is
new. **Add `'qi'` to that whitelist**, and route it to `cultivation.qi` (and
`cultivation.totalQiEarned`) rather than a top-level field.

This is the single line of `discoveryEngine.js` this ticket may change. Nothing
else in that file may be modified. If you find yourself needing a second engine
change, stop and escalate — it means Ticket 1's condition or action inventory was
specified too narrowly, which is worth knowing.

### 8.3 The definition

Add one definition to `DISCOVERY_DEFINITIONS`:

```js
{
  id: 'qi_awakening',
  initialState: 'unknown',
  transitions: [
    // unknown → suspected: the body is finished, and the wall has been met.
    {
      from: 'unknown',
      to: 'suspected',
      conditions: [
        { type: 'StatReached', stat: 'strength',     value: 300 },
        { type: 'StatReached', stat: 'intelligence', value: 300 },
        { type: 'StatReached', stat: 'vitality',     value: 300 },
        { type: 'StatReached', stat: 'agility',      value: 300 },
        { type: 'DungeonFloorReached', dungeon: 2, floor: 6 },
        { type: 'CounterReached', counter: 'totalDungeonFailures', value: 3 },
      ],
      actions: [
        { type: 'AddLogEntry', message: '<flavor line 1 from §9>' },
        { type: 'AppendRunLog' },
        { type: 'TriggerVisualEffect', effect: 'hint_glow_soft', intensity: 'low' },
      ],
    },

    // suspected → discovered: sustained meditation while suspecting.
    {
      from: 'suspected',
      to: 'discovered',
      conditions: [
        { type: 'TimeInActivity', key: 'qi_stillness', activity: 'meditation', duration: 120 },
      ],
      actions: [
        { type: 'AddLogEntry', message: '<flavor line 2 from §9>' },
        { type: 'AppendRunLog' },
        { type: 'UnlockFeature', feature: 'cultivation' },
        { type: 'GrantResource', resource: 'qi', amount: 10 },
        { type: 'TriggerVisualEffect', effect: 'breakthrough_flare', intensity: 'high' },
      ],
    },

    // discovered → mastered: reached the final rank.
    {
      from: 'discovered',
      to: 'mastered',
      conditions: [
        { type: 'CounterReached', counter: 'cultivationRank', value: 6 },
      ],
      actions: [
        { type: 'AddLogEntry', message: '<flavor line 3 from §9>' },
        { type: 'AppendRunLog' },
        { type: 'TriggerVisualEffect', effect: 'reveal_shimmer', intensity: 'high' },
      ],
    },
  ],
}
```

Three notes on the above:

**The `totalDungeonFailures >= 3` condition is deliberate.** It ensures the player
has actually *hit* the wall and felt it, not merely walked past the floor
threshold. Discovery should follow frustration, not precede it.

**The 120-tick meditation requirement is the design centrepiece.** It is two
uninterrupted minutes of the least rewarding activity in the game, and Ticket 1
§6.3 specifies that switching away resets the counter to zero. That is the point:
the mechanic is stillness, and the game asks the player to actually be still. The
`hint_glow_soft` effect from the `suspected` transition is the only signal that
anything is happening — which is why Ticket 2's `suspected`-state glow had to be
ambiguous rather than a notification badge.

**`cultivationRank` is a new counter.** Add it to Ticket 1 §6.3's
`CounterReached` whitelist, reading `state.cultivation?.rank ?? 0`. This is a
whitelist entry in the condition dispatcher, not new engine architecture — it is
covered by §8.2's single permitted change, but list it separately in the PR.

### 8.4 The unreachability check

Confirm by hand before implementing: a player who reaches
`DungeonFloorReached { dungeon: 2, floor: 6 }` **can** have all four stats at 300.
Per Ticket 0.5, the soft cap exceeds 300 by roughly level 15 for a player who has
cleared Dark Forest and Ancient Ruins, and Sunken Citadel access requires clearing
Ancient Ruins. If the Ticket 0.5 simulator's `optimal` policy shows stats reaching
300 *after* SC Floor 6 is first cleared, the ordering still works — the discovery
simply fires later. If it shows stats **never** reaching 300, this definition is
unreachable and the ticket is blocked. Verify against
`docs/balance-baseline-300cap.md` before writing code.

---

## 9. Copy

Three flavor lines, in the established voice of this game — understated, second
person, no exclamation marks, no explanation of mechanics.

| Transition | Line |
|---|---|
| → suspected | `Your body has nothing left to give. And yet something in your chest keeps count of a rhythm you never learned.` |
| → discovered | `The stillness holds. Beneath the noise of muscle and bone, something older begins to move — and it answers to you.` |
| → mastered | `You have walked the whole road. What was once a limit is now simply a place you passed through.` |

Breakthrough lines, one per rank, prepended by `CULTIVATION_ADVANCE`:

| Rank | Line |
|---|---|
| Qi Gathering | `The rhythm steadies. You can hold it now without trying.` |
| Qi Condensation | `What was mist has become water. It has weight.` |
| Foundation | `Something settles into place that will not move again.` |
| Core Formation | `A center forms. Everything else now orbits it.` |
| Nascent Soul | `You feel yourself become something with an inside.` |
| Ascendant | `The Citadel no longer seems deep.` |

Store these as a `flavor` field on each rank object in `CULTIVATION.RANKS`
(rank 0's is `null`).

---

## 10. UI

A new **Cultivation** tab in `components.jsx`, following the established pattern.

**Visibility:** the tab appears only when `state.cultivation.cultivationUnlocked`
is true, mirroring how the Workshop tab is gated on `workshopUnlocked`. Set that
flag in the same reducer path that handles the `UnlockFeature` action's effect —
read it via `isFeatureUnlocked(state, 'cultivation')` from Ticket 1 §8.3 rather
than checking engine internals directly.

**Contents:**

1. Current rank name and stat cap, prominent.
2. Qi balance, and lifetime `totalQiEarned` smaller beneath it.
3. The next rank: name, cost, the new stat cap it grants, and an **Advance**
   button, disabled when `qi < cost` with the shortfall shown.
4. At max rank, replace the button with the Ascendant flavor line.
5. The full ladder as a progress list — claimed ranks with their flavor line
   shown, future ranks with names and costs visible. Do not hide future ranks;
   the ladder is the motivation.
6. One line explaining where Qi comes from:
   `Qi condenses in the deep floors of the Sunken Citadel.` Nothing more specific
   — do not print the formula.

**Styling:** reuse the existing idiom. Purple `#a855f7` accents, the
`GothicLancetFrame` corner overlay, `FiligreeDivider` between sections. Match
`WorkshopTab`'s structure closely; it is the nearest analogue.

**Stat bars:** `StatBar` in `components.jsx` currently hardcodes `value / 300` for
its fill percentage. Change it to take the cap from `getStatCap(state)` so bars
read correctly past rank 0. This is a required change — leaving it will show every
stat pinned at 100% full from Qi Gathering onward.

---

## 11. Acceptance criteria

1. `CULTIVATION` is exported from `gameData.js` with the exact rank table in §3.
2. `getStatCap` is exported from `gameLogic.js`; `clampStat` takes an optional cap
   defaulting to `STAT_HARD_CAP`.
3. Every `clampStat` call site from Ticket 0.5 passes `getStatCap(state)`. The PR
   lists them and the list matches Ticket 0.5's.
4. `cultivation` is a new top-level state key. No existing field's shape changed.
5. `discoveryEngine.js` was changed in exactly two places: `'qi'` added to the
   `GrantResource` whitelist, and `cultivationRank` added to the `CounterReached`
   whitelist. Nothing else.
6. `discoveryPresentation.js` changed only by removing the `dev_example_hint` entry.
7. `dev_example_discovery` is gone from `discoveryData.js`, and loading a save that
   contains it prunes the orphaned entry without error.
8. Clearing SC Floor 4 awards 1 Qi plus a 5 Qi first-clear bonus; clearing it again
   awards 1. Floors 1–3 award 0. Verified in the Cultivation tab.
9. Being defeated on any SC floor awards 0 Qi.
10. `CULTIVATION_ADVANCE` with insufficient Qi is a silent no-op. With sufficient
    Qi it deducts, increments rank, and logs both lines.
11. `CULTIVATION_ADVANCE` at Ascendant is a silent no-op.
12. After reaching Qi Gathering, training past 300 works and stops at exactly 350.
13. `StatBar` fills correctly against the current cap at every rank.
14. The Cultivation tab is invisible before the discovery and appears after.
15. The `suspected` transition fires only when all four stats are 300 **and**
    SC Floor 6 is cleared **and** at least 3 dungeon failures have occurred.
16. The `discovered` transition requires 120 consecutive meditation ticks;
    switching activity at tick 119 resets to 0 and it does not fire.
17. Reloading the page mid-meditation preserves progress to within the 10 s save
    window.
18. The `suspected` transition produces a visible soft glow via Ticket 2; the
    `discovered` transition produces the flare.
19. If §3.2's Warrior fix was applied, `COMPANIONS.warrior.bonus.value` is `0.7`
    and the Ticket 0.5 simulator has been re-run with
    `docs/balance-baseline-300cap.md` updated.
20. A simulator run of the `optimal` policy reaches Ascendant and fully clears the
    Sunken Citadel, and the measured minutes-per-rank are within ±25% of §3.1.
21. All four legacy discoveries still fire unchanged.

---

## 12. Out of scope

Elemental Essence variants, Mind Rank / Insight / Soul Strength as separate
tracks, dungeon entry requirements gated on cultivation rank, new dungeons, relic
awakening, class ascension, prestige, Qi multipliers or Qi-related potions,
offline Qi accrual, migrating the four legacy discoveries, a test framework.

---

## 13. The real acceptance criterion

Ticket 1 claimed that if the engine was specified correctly, this ticket would
add **no engine code**. The honest result is two whitelist entries — one resource
name, one counter name.

If implementing this ticket required more than that, record precisely what was
missing and why in the PR description. That gap is the most valuable output of
this epic, because every future hidden mechanic will hit it too.
