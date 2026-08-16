# Ticket 2 — Discovery Presentation Layer

**Epic:** Hidden Discovery & Breakthrough Framework
**Depends on:** Ticket 1 (Discovery State Engine) — must be merged first.
**Type:** Presentation infrastructure. No gameplay, no new discoveries, no balance changes.

---

## 1. Summary

Build the consumer for the `discoveryEngine.pendingEffects` queue that Ticket 1
fills but nothing reads. Turn a queued effect request into a visible, temporary
CSS animation applied to a named region of the UI, then clean it up.

This ticket ships reusable presentation infrastructure and proves it with the
dev example discovery from Ticket 1. It adds no player-facing content.

---

## 2. Ground truth: what this codebase actually has

Verified by repo-wide survey. Do not assume otherwise.

- **No `<canvas>`. No `requestAnimationFrame`. No `<audio>`. No particle library.**
  Zero matches repo-wide. None of these are introduced here.
- Visual effects in this app are **CSS `@keyframes` injected via inline `<style>`
  tags inside JSX**. See `title-shimmer` and `glow-pulse` in
  `chronicle-of-power.jsx`.
- The single existing precedent for a *state-driven* effect is
  **`workshop-tab-glow`** in `chronicle-of-power.jsx`: a keyframe conditionally
  applied to the Workshop tab button when
  `state.tick - state.workshopUnlockTick < 60`. This ticket generalizes exactly
  that pattern.
- Everything in `src/gothic/` (`Background.jsx`, `Frames.jsx`, `Ornaments.jsx`)
  is static ambient decoration driven by a seeded PRNG at module load. It is not
  state-driven and must not be modified.
- The app root is a single `useReducer` in `chronicle-of-power.jsx`. A 1 Hz
  `setInterval` dispatches `{type:'TICK'}`. A second 10 s `setInterval`
  serializes the whole state to `localStorage`.

**Leave `workshop-tab-glow` exactly as it is.** Do not migrate it onto the new
system. Same reasoning as Ticket 1's stance on the four legacy discoveries:
migrating working code proves nothing and adds risk.

---

## 3. Non-goals

- Canvas, WebGL, particles, sprite animation, `requestAnimationFrame`
- Audio of any kind
- Camera effects, screen shake, page-level transforms
- New discoveries, new gameplay, new resources
- Any change to `discoveryEngine.js`'s evaluation logic or condition/action inventory
- Any change to `src/gothic/`
- Modifying or removing legacy discovery UI conditionals in `components.jsx`
- A test framework

---

## 4. Architectural decision: effects are ephemeral

Active effects live in **React component state**, not reducer state.

The reducer's job is game simulation; it is serialized to `localStorage` every 10
seconds and is replayed deterministically by the balance simulator. A 900 ms
glow is not simulation state and must not be either of those things.

Consequence, and this is intended: **a page reload mid-animation loses the
animation.** The underlying discovery state transition is already permanent in
reducer state, so nothing of value is lost. Do not add persistence for active
effects.

The `pendingEffects` queue itself lives in reducer state because the engine is
pure and has no other way to communicate outward. Draining it requires a reducer
action — see §7.

---

## 5. Effect slots

An effect must know *where* to render. Rather than passing DOM selectors through
data, define a finite enum of named regions.

Create `src/discoveryPresentation.js` exporting:

```js
// Named UI regions an effect may target. An effect requesting an unknown slot
// is dropped with a console.warn.
export const EFFECT_SLOTS = {
  GLOBAL:        'global',        // the outermost app container
  STATS_PANEL:   'stats_panel',   // left column
  CENTER_PANEL:  'center_panel',  // center column
  LOG_PANEL:     'log_panel',     // right column
  TAB_TRAINING:  'tab_training',
  TAB_DUNGEONS:  'tab_dungeons',
  TAB_COMPANIONS:'tab_companions',
  TAB_EQUIPMENT: 'tab_equipment',
  TAB_WORKSHOP:  'tab_workshop',
};
```

If Ticket 0.5's source audit revealed additional tabs beyond these (the `dist/`
bundle shows an `achievements` tab that may not be in the surveyed source), add a
slot for each and note it in the PR.

---

## 6. Effect registry

Also in `src/discoveryPresentation.js`:

```js
export const EFFECT_REGISTRY = {
  // [effectName]: {
  //   slot:        one of EFFECT_SLOTS
  //   className:   CSS class applied to that slot's element
  //   durationMs:  how long the class stays applied
  //   priority:    integer; higher wins slot contention (see §8)
  // }
};
```

Ship exactly these five entries. Each maps to a keyframe defined in §9.

| Effect name | Slot | Class | Duration | Priority |
|---|---|---|---|---|
| `hint_glow_soft` | `GLOBAL` | `fx-glow-soft` | 4000 | 10 |
| `hint_pulse` | `GLOBAL` | `fx-pulse` | 3000 | 20 |
| `reveal_shimmer` | `GLOBAL` | `fx-shimmer` | 2500 | 40 |
| `breakthrough_flare` | `GLOBAL` | `fx-flare` | 1800 | 60 |
| `dev_example_hint` | `TAB_TRAINING` | `fx-glow-soft` | 4000 | 10 |

`GLOBAL` is the default slot for the four real effects because Ticket 2 ships no
content that knows which panel is relevant. Ticket 3 may re-point them by editing
this table — that is a data change, not a code change, and is the point of the
registry.

An effect name absent from the registry is dropped with a single
`console.warn` per unknown name per session. It must never throw. Effect names
are authored by hand in `discoveryData.js`, so typos are expected and must
degrade quietly.

The `intensity` field that Ticket 1's `TriggerVisualEffect` action records
(`'low' | 'normal' | 'high'`, defaulting to `'normal'`) maps to a CSS custom
property, not to a separate class:

| intensity | `--fx-intensity` |
|---|---|
| `low` | `0.4` |
| `normal` | `1` |
| `high` | `1.6` |

An unrecognized intensity is treated as `normal`.

---

## 7. Draining the queue

### 7.1 New reducer action

Ticket 1 forbade adding a discovery-related action to `gameReducer`. **Ticket 2
lifts that constraint for exactly one action.**

Add to `gameReducer` in `gameLogic.js`:

```js
case 'CONSUME_DISCOVERY_EFFECTS': {
  const [nextState] = consumePendingEffects(state);
  return nextState;
}
```

`consumePendingEffects` is already exported from `discoveryEngine.js` per Ticket 1
§8.3. Do not reimplement it. Do not add any other new action type.

Note the shape: the reducer discards the returned effects array and keeps only
the cleared state. The component reads the effects from `state` *before*
dispatching. This keeps the reducer pure and free of presentation concerns.

### 7.2 The hook

Create `src/useDiscoveryEffects.js`:

```js
/**
 * Drains discoveryEngine.pendingEffects into ephemeral React state and returns
 * a slot-class lookup.
 *
 * @param  {object}   state    - full game state
 * @param  {function} dispatch - reducer dispatch
 * @returns {{ getSlotClass: (slot: string) => string,
 *             getSlotStyle: (slot: string) => object }}
 */
export function useDiscoveryEffects(state, dispatch) { /* ... */ }
```

Behaviour:

1. A `useEffect` watches `state.discoveryEngine?.pendingEffects`. When its length
   is greater than zero:
   - Read the queued effects from the current `state`.
   - Resolve each against `EFFECT_REGISTRY`, dropping unknowns with a warn.
   - Add the survivors to local `useState` as active effects, each stamped with
     an `expiresAt` of `Date.now() + durationMs` and a unique key.
   - Dispatch `{ type: 'CONSUME_DISCOVERY_EFFECTS' }`.
2. A single `setInterval` at **250 ms** sweeps active effects and removes any
   whose `expiresAt` has passed. One shared reaper, not one `setTimeout` per
   effect — per-effect timers leak on unmount and are harder to reason about.
   The interval must clear on unmount.
3. The reaper interval only runs while at least one effect is active. When the
   active list empties, clear the interval. Do not run a 250 ms timer forever in
   an app whose main loop is 1 Hz.
4. `getSlotClass(slot)` returns the `className` of the highest-priority active
   effect targeting that slot, or `''` if none.
5. `getSlotStyle(slot)` returns `{ '--fx-intensity': <value> }` for that same
   winning effect, or `{}` if none.

### 7.3 Suppression rules

Skip step 1 entirely — drain the queue and add nothing to the active list — when
either of the following is true:

- **Sim mode is running.** `SIM_ENABLED && simMode` is true in
  `chronicle-of-power.jsx`. At up to 200× tick speed, effects would queue faster
  than they expire and the UI would seize. Pass a `suppressed` boolean into the
  hook rather than having the hook reach for the flag itself.
- **The user prefers reduced motion.**
  `window.matchMedia('(prefers-reduced-motion: reduce)').matches`. Evaluate once
  on mount and subscribe to changes.

In both cases the queue must still be drained, or it will hit its 32-entry cap
and hold stale entries indefinitely.

---

## 8. Slot contention

Multiple effects may be active at once. This is the rule Ticket 1 explicitly
deferred; it is now defined.

- **Different slots: fully concurrent.** Two effects on different slots both
  render. No interaction, no queueing.
- **Same slot: highest `priority` wins.** Only the winner's class and intensity
  are applied. The losers remain in the active list and expire on their own
  schedule — they simply do not render while outranked. If the winner expires
  first and a loser is still live, the loser becomes visible for its remaining
  time. Do not extend or restart any effect's duration on contention.
- **Same slot, equal priority: the most recently added wins.** Ties break by
  insertion order, newest first.
- **Cap the active list at 8 effects.** On overflow, drop the lowest-priority
  entry; break ties by dropping the oldest.

---

## 9. Keyframes

Create `src/gothic/EffectStyles.jsx`, exporting a component that renders exactly
one `<style>` block. Mount it once, near the top of `ChronicleOfPower`'s returned
tree, alongside `<GothicBackground />`.

This matches the existing inline-`<style>` idiom in this codebase. Do not add a
CSS file, a CSS module, or a styling dependency.

Required classes and their character:

| Class | Behaviour |
|---|---|
| `fx-glow-soft` | Slow, low-amplitude `box-shadow` breathe. Ambiguous — this is the "something is here" hint for the `suspected` state. Must not read as a notification badge. |
| `fx-pulse` | Faster, higher-amplitude version of the same. Escalated ambiguity. |
| `fx-shimmer` | A `background-position` sweep across a gradient overlay, echoing the existing `title-shimmer` keyframe. Signals a reveal. |
| `fx-flare` | Single non-repeating bloom: a brief scale-and-glow that settles. For breakthroughs. |

Constraints on all four:

- Animate **only** `box-shadow`, `opacity`, `filter`, `background-position`, and
  `transform: scale()`. Never animate layout properties — no `width`, `height`,
  `margin`, `padding`, `top`, `left`.
- Every animated magnitude must be multiplied by `var(--fx-intensity, 1)` via
  `calc()` so §6's intensity mapping actually does something.
- `fx-glow-soft`, `fx-pulse`, and `fx-shimmer` loop (`infinite`); the hook's
  duration governs how long they run. `fx-flare` runs once with
  `animation-fill-mode: forwards`.
- All four must include `pointer-events: none` on any pseudo-element overlay so
  effects never intercept clicks.
- Use the established palette: purple `#a855f7`, pink `#ec4899`, gold `#e8b830`.

Wrap the entire block in a `@media (prefers-reduced-motion: no-preference)`
query as a second line of defence behind §7.3.

---

## 10. Wiring the slots

In `chronicle-of-power.jsx`:

```js
const { getSlotClass, getSlotStyle } = useDiscoveryEffects(state, dispatch, suppressed);
```

Then, for each slot, merge into the existing element:

- Append `getSlotClass(SLOT)` to the element's existing `className` string.
- Spread `getSlotStyle(SLOT)` into the element's existing `style` object,
  **after** the existing properties so it cannot be overwritten.

Do not restructure the JSX. Do not add wrapper `<div>`s. Do not change any
existing class or style value. The three column panels and the tab buttons
already exist; this is an additive append at each.

For `GLOBAL`, target the outermost `<div>` of `ChronicleOfPower` (the one with
`className="min-h-screen text-white p-4"`).

For the tab slots, the tab buttons are generated in a `.map()`; derive the slot
name as `` `tab_${tab}` `` and look it up.

---

## 11. Acceptance criteria

No test framework exists and this ticket does not add one. Acceptance is manual.

1. `src/discoveryPresentation.js`, `src/useDiscoveryEffects.js`, and
   `src/gothic/EffectStyles.jsx` exist.
2. `EFFECT_SLOTS` and `EFFECT_REGISTRY` are exported and contain exactly the
   entries in §5 and §6 (plus any extra tab slots found during the source audit).
3. Exactly one new reducer action, `CONSUME_DISCOVERY_EFFECTS`, was added. `grep`
   for new `case '` additions in `gameLogic.js` returns exactly one.
4. `consumePendingEffects` is imported and used; it was not reimplemented.
5. `discoveryEngine.js` was not modified.
6. No file under `src/gothic/` other than the new `EffectStyles.jsx` was modified.
7. Training from a fresh save until the Ticket 1 dev example reaches `suspected`
   produces a visible soft glow on the **Training tab button** for ~4 seconds,
   which then stops cleanly with no residual style.
8. After that effect fires, `state.discoveryEngine.pendingEffects` is empty.
9. Toggling sim mode on, then triggering the dev discovery, drains the queue and
   renders **nothing**. `pendingEffects` still empties.
10. With OS-level reduced motion enabled, the same: queue drains, nothing animates.
11. Temporarily adding two `TriggerVisualEffect` actions on different slots to
    the dev definition renders both concurrently.
12. Temporarily adding two effects on the **same** slot renders only the
    higher-priority one, and the lower-priority one does not appear afterwards
    unless it still has time remaining when the winner expires.
13. Adding a `TriggerVisualEffect` with an effect name absent from the registry
    logs one warning, renders nothing, and does not throw.
14. The 250 ms reaper interval is not running when no effects are active. Verify
    by breakpoint or by logging interval setup and teardown.
15. Unmounting the component (React StrictMode double-mount in dev counts) leaves
    no orphaned interval.
16. `workshop-tab-glow` still fires on its original schedule after a Sunken
    Citadel clear, unchanged.
17. All four legacy discoveries still fire and still render their existing UI
    conditionals unchanged.

---

## 12. Note for Ticket 3

Ticket 3 needs no code from this file. It authors `TriggerVisualEffect` actions
in `discoveryData.js` using the five registry names above, and may re-point their
`slot` values by editing `EFFECT_REGISTRY`. If Ticket 3 finds it needs a *sixth*
kind of animation, that is a new registry entry plus a new keyframe — additive,
and a signal that this ticket's five were chosen too narrowly. Record it.
