// ── Hidden Discovery & Breakthrough Framework — engine ───────────────────────
// Generic, data-driven rule engine that advances discoveries through
// unknown → suspected → discovered → mastered based on observable game
// state, evaluated once per tick from gameLogic.js's processTick.
//
// Reads from ./gameData and ./discoveryData only. MUST NOT import from
// ./gameLogic — the dependency runs one way: gameLogic.js imports this file,
// never the reverse.
//
// components.jsx and future UI code must query discovery state only through
// the public API at the bottom of this file — never reach into
// state.discoveryEngine directly.

import { STAT_HARD_CAP, CAPPED_STATS, DUNGEONS, COMPANIONS, CULTIVATION } from './gameData';
import { DISCOVERY_DEFINITIONS } from './discoveryData';

const STATE_ORDER = ['unknown', 'suspected', 'discovered', 'mastered'];
const STATE_RANK = Object.fromEntries(STATE_ORDER.map((s, i) => [s, i]));

// Duplicated from gameLogic.js's getStatCap/clampStat rather than imported,
// to keep the engine → gameData-only dependency direction (see header
// comment). Ticket 3 §4.3 requires GrantResource's stat grants to respect
// the player's current cultivation-rank cap, not the fixed rank-0 value —
// see the PR note on discoveryEngine.js's "exactly two changes" constraint.
function getStatCap(state) {
  const rankIndex = state.cultivation?.rank ?? 0;
  return CULTIVATION.RANKS[rankIndex]?.statCap ?? STAT_HARD_CAP;
}
function clampStat(value, cap = STAT_HARD_CAP) {
  if (!Number.isFinite(value)) return 0;
  return Math.min(cap, Math.max(0, value));
}

// Warn-once registry — diagnostic only, never affects returned state or
// evaluation results. Keyed by an arbitrary namespaced string.
const _warned = new Set();
function warnOnce(key, message) {
  if (_warned.has(key)) return;
  _warned.add(key);
  console.warn(message);
}

function isLegalTransition(from, to) {
  if (!(from in STATE_RANK) || !(to in STATE_RANK)) return false;
  return STATE_RANK[to] > STATE_RANK[from];
}

function defaultDiscoveryEngineState() {
  return { discoveries: {}, featureFlags: {}, pendingEffects: [] };
}

// ── CONDITIONS ────────────────────────────────────────────────────────────

const STATABLE_STATS = ['strength', 'intelligence', 'vitality', 'agility', 'focus'];
const COUNTER_WHITELIST = ['totalFloorsCleared', 'totalTrainingActions', 'totalDungeonFailures', 'totalBrews', 'gold', 'level', 'tick', 'cultivationRank'];
const FLAG_WHITELIST = ['focusDiscovered', 'scholarStaffDiscovered', 'warriorSwordDiscovered', 'merchantDiscovered', 'workshopUnlocked', 'voidDraughtFirstUsed'];

const ACTIVITY_PREDICATES = {
  meditation:      s => s.currentActivity === 'training' && s.trainingActivity === 'meditation',
  combat_training: s => s.currentActivity === 'training' && s.trainingActivity === 'combat',
  magic_study:     s => s.currentActivity === 'training' && s.trainingActivity === 'magic',
  dungeon:         s => s.currentActivity === 'dungeon',
  idle:            s => s.currentActivity === null,
};

function evalCondition(state, cond, progress) {
  switch (cond.type) {
    case 'StatReached': {
      if (!STATABLE_STATS.includes(cond.stat)) {
        warnOnce(`stat:${cond.stat}`, `[discoveryEngine] StatReached: unknown stat "${cond.stat}"`);
        return false;
      }
      return (state[cond.stat] ?? 0) >= cond.value;
    }
    case 'CounterReached': {
      if (!COUNTER_WHITELIST.includes(cond.counter)) {
        warnOnce(`counter:${cond.counter}`, `[discoveryEngine] CounterReached: "${cond.counter}" is not in the counter whitelist`);
        return false;
      }
      // cultivationRank is nested (state.cultivation.rank), not a top-level
      // field like the rest of the whitelist — special-cased here rather
      // than flattened onto state, since cultivation.rank is authored and
      // owned by gameLogic.js's CULTIVATION_ADVANCE, not this engine.
      const counterValue = cond.counter === 'cultivationRank'
        ? (state.cultivation?.rank ?? 0)
        : (state[cond.counter] || 0);
      return counterValue >= cond.value;
    }
    case 'DungeonCompleted': {
      const d = DUNGEONS[cond.dungeon];
      if (!d) {
        warnOnce(`dungeon:${cond.dungeon}`, `[discoveryEngine] DungeonCompleted: dungeon index ${cond.dungeon} is out of range`);
        return false;
      }
      return (state.dungeonProgress?.[cond.dungeon] || 0) >= d.floors;
    }
    case 'DungeonFloorReached': {
      const d = DUNGEONS[cond.dungeon];
      if (!d) {
        warnOnce(`dungeon:${cond.dungeon}`, `[discoveryEngine] DungeonFloorReached: dungeon index ${cond.dungeon} is out of range`);
        return false;
      }
      return (state.dungeonProgress?.[cond.dungeon] || 0) >= cond.floor;
    }
    case 'CompanionActive': {
      if (!COMPANIONS[cond.companion]) {
        warnOnce(`companion:${cond.companion}`, `[discoveryEngine] CompanionActive: unknown companion "${cond.companion}"`);
        return false;
      }
      return (state.activeCompanions || []).includes(cond.companion);
    }
    case 'FlagSet': {
      if (!FLAG_WHITELIST.includes(cond.flag)) {
        warnOnce(`flag:${cond.flag}`, `[discoveryEngine] FlagSet: "${cond.flag}" is not in the flag whitelist`);
        return false;
      }
      return state[cond.flag] === true;
    }
    case 'TimeInActivity': {
      return (progress?.[cond.key] || 0) >= cond.duration;
    }
    default:
      warnOnce(`condtype:${cond.type}`, `[discoveryEngine] unrecognized condition type "${cond.type}"`);
      return false;
  }
}

// Advances every TimeInActivity counter named in `conditions` by one rule:
// predicate true this tick → increment; false → reset to 0. Returns the
// (possibly unchanged) progress object plus whether anything changed.
function updateTimeInActivityCounters(state, progress, conditions) {
  let next = progress;
  let changed = false;
  for (const cond of conditions) {
    if (cond.type !== 'TimeInActivity') continue;
    const predicate = ACTIVITY_PREDICATES[cond.activity];
    if (!predicate) {
      warnOnce(`activity:${cond.activity}`, `[discoveryEngine] TimeInActivity: unknown activity "${cond.activity}"`);
      continue;
    }
    const active = predicate(state);
    const cur = progress?.[cond.key] || 0;
    const nextVal = active ? cur + 1 : 0;
    if (nextVal !== cur) {
      if (!changed) { next = { ...progress }; changed = true; }
      next[cond.key] = nextVal;
    }
  }
  return { progress: next, changed };
}

// ── ACTIONS ───────────────────────────────────────────────────────────────

const GRANTABLE_RESOURCES = ['gold', 'xp', 'strength', 'intelligence', 'vitality', 'agility', 'qi'];

function applyAction(state, action, ctx) {
  switch (action.type) {
    case 'UnlockFeature': {
      return {
        ...state,
        discoveryEngine: {
          ...state.discoveryEngine,
          featureFlags: { ...state.discoveryEngine.featureFlags, [action.feature]: true },
        },
      };
    }
    case 'GrantResource': {
      if (!GRANTABLE_RESOURCES.includes(action.resource)) {
        warnOnce(`resource:${action.resource}`, `[discoveryEngine] GrantResource: "${action.resource}" is not grantable`);
        return state;
      }
      if (!Number.isFinite(action.amount)) {
        warnOnce(`amount:${ctx.discoveryId}`, `[discoveryEngine] GrantResource: non-finite amount for "${action.resource}"`);
        return state;
      }
      if (action.resource === 'qi') {
        const cur = state.cultivation ?? {};
        const nextQi = (cur.qi ?? 0) + action.amount;
        const nextTotal = (cur.totalQiEarned ?? 0) + Math.max(0, action.amount);
        return { ...state, cultivation: { ...cur, qi: nextQi, totalQiEarned: nextTotal } };
      }
      const grown = (state[action.resource] ?? 0) + action.amount;
      const next = CAPPED_STATS.includes(action.resource) ? clampStat(grown, getStatCap(state)) : grown;
      return { ...state, [action.resource]: next };
    }
    case 'AddLogEntry': {
      return { ...state, activityLog: [action.message, ...(state.activityLog || [])].slice(0, 50) };
    }
    case 'AppendRunLog': {
      return {
        ...state,
        runLog: [...(state.runLog || []), { e: 'discovery_transition', t: state.tick, id: ctx.discoveryId, from: ctx.from, to: ctx.to }],
      };
    }
    case 'TriggerVisualEffect': {
      const list = state.discoveryEngine.pendingEffects || [];
      const grown = [...list, { effect: action.effect, intensity: action.intensity ?? 'normal', tick: state.tick, discoveryId: ctx.discoveryId }];
      const capped = grown.length > 32 ? grown.slice(grown.length - 32) : grown;
      return { ...state, discoveryEngine: { ...state.discoveryEngine, pendingEffects: capped } };
    }
    default:
      warnOnce(`action:${action.type}`, `[discoveryEngine] unrecognized action type "${action.type}"`);
      return state;
  }
}

// ── NORMALIZATION ────────────────────────────────────────────────────────

// Reconciles state.discoveryEngine against DISCOVERY_DEFINITIONS: creates
// entries for new definitions, discards entries for removed definitions,
// and resets any entry whose stored state isn't one of the four legal
// states. This is what stands in for save migration — see Ticket 1 §5.5.
function normalize(state) {
  let de = state.discoveryEngine;
  let deChanged = false;
  if (!de || typeof de !== 'object') {
    de = defaultDiscoveryEngineState();
    deChanged = true;
  }

  let discoveries = de.discoveries || {};
  let nextDiscoveries = discoveries;
  let discChanged = false;
  const defIds = new Set(DISCOVERY_DEFINITIONS.map(d => d.id));

  for (const def of DISCOVERY_DEFINITIONS) {
    const entry = discoveries[def.id];
    const invalid = entry && !STATE_ORDER.includes(entry.state);
    if (invalid) {
      warnOnce(`badstate:${def.id}`, `[discoveryEngine] "${def.id}" had invalid state "${entry.state}" — resetting to "${def.initialState}"`);
    }
    if (!entry || invalid) {
      if (!discChanged) { nextDiscoveries = { ...discoveries }; discChanged = true; }
      nextDiscoveries[def.id] = { state: def.initialState, progress: {}, timestamps: { [def.initialState]: state.tick || 0 } };
    }
  }
  for (const id of Object.keys(discoveries)) {
    if (!defIds.has(id)) {
      if (!discChanged) { nextDiscoveries = { ...discoveries }; discChanged = true; }
      delete nextDiscoveries[id];
    }
  }

  if (discChanged) { de = { ...de, discoveries: nextDiscoveries }; deChanged = true; }
  if (!de.featureFlags)              { de = { ...de, featureFlags: {} };   deChanged = true; }
  if (!Array.isArray(de.pendingEffects)) { de = { ...de, pendingEffects: [] }; deChanged = true; }

  return { discoveryEngine: de, changed: deChanged };
}

function setDiscoveryProgress(state, id, progress) {
  const discoveries = state.discoveryEngine.discoveries;
  return {
    ...state,
    discoveryEngine: {
      ...state.discoveryEngine,
      discoveries: { ...discoveries, [id]: { ...discoveries[id], progress } },
    },
  };
}

function setDiscoveryState(state, id, newStateName, tick) {
  const discoveries = state.discoveryEngine.discoveries;
  const entry = discoveries[id];
  return {
    ...state,
    discoveryEngine: {
      ...state.discoveryEngine,
      discoveries: {
        ...discoveries,
        [id]: { ...entry, state: newStateName, timestamps: { ...entry.timestamps, [newStateName]: tick } },
      },
    },
  };
}

// ── ENGINE ────────────────────────────────────────────────────────────────

/**
 * Evaluate every discovery definition against the current state, apply at
 * most one transition per discovery, and return the resulting state.
 *
 * Pure: no mutation of the input, no Math.random, no Date.now, no
 * localStorage, no DOM. (console.warn is a diagnostic side channel only —
 * it never affects the returned state or evaluation outcome.)
 */
export function evaluateDiscoveries(state) {
  const { discoveryEngine, changed: normChanged } = normalize(state);
  let working = normChanged ? { ...state, discoveryEngine } : state;
  let anyChange = normChanged;

  for (const def of DISCOVERY_DEFINITIONS) {
    const entry = working.discoveryEngine.discoveries[def.id];
    const currentState = entry.state;
    if (currentState === 'mastered') continue;

    const candidates = def.transitions.filter(t => t.from === currentState);
    if (candidates.length === 0) continue;

    let progress = entry.progress || {};
    let progressChanged = false;
    for (const t of candidates) {
      const result = updateTimeInActivityCounters(working, progress, t.conditions);
      if (result.changed) { progress = result.progress; progressChanged = true; }
    }
    if (progressChanged) {
      working = setDiscoveryProgress(working, def.id, progress);
      anyChange = true;
    }

    const satisfied = candidates.find(t => t.conditions.every(c => evalCondition(working, c, progress)));
    if (!satisfied) continue;

    if (!isLegalTransition(satisfied.from, satisfied.to)) {
      warnOnce(
        `illegal:${def.id}:${satisfied.from}->${satisfied.to}`,
        `[discoveryEngine] "${def.id}": illegal transition ${satisfied.from} → ${satisfied.to} skipped`
      );
      continue;
    }

    working = setDiscoveryState(working, def.id, satisfied.to, working.tick);
    anyChange = true;

    const ctx = { discoveryId: def.id, from: satisfied.from, to: satisfied.to };
    for (const action of satisfied.actions) {
      working = applyAction(working, action, ctx);
    }
  }

  return anyChange ? working : state;
}

// ── PUBLIC API ────────────────────────────────────────────────────────────
// The only surface components.jsx / future UI code may use.

export function getDiscoveryState(state, id) {
  const entry = state?.discoveryEngine?.discoveries?.[id];
  if (!entry || !STATE_ORDER.includes(entry.state)) return 'unknown';
  return entry.state;
}

export function isDiscoverySuspected(state, id) {
  return getDiscoveryState(state, id) === 'suspected';
}

export function isDiscoveryDiscovered(state, id) {
  return STATE_RANK[getDiscoveryState(state, id)] >= STATE_RANK.discovered;
}

export function isDiscoveryMastered(state, id) {
  return getDiscoveryState(state, id) === 'mastered';
}

export function isFeatureUnlocked(state, feature) {
  return state?.discoveryEngine?.featureFlags?.[feature] === true;
}

export function consumePendingEffects(state) {
  const effects = state?.discoveryEngine?.pendingEffects || [];
  if (effects.length === 0) return [state, effects];
  return [{ ...state, discoveryEngine: { ...state.discoveryEngine, pendingEffects: [] } }, effects];
}
