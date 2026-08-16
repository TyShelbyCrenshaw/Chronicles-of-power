// simulate-bond.js — Chronicle of Power Bond Wall Simulation
// Run with:  node simulate-bond.js
// Output:    sim-results/bond-latest.txt
//            sim-results/bond-latest.json
//
// Tests the Bond mechanic before implementing in production code.
// Adds a 4th dungeon (Hollow Reach) requiring a Bold companion + sufficient Bond.
// Three strategies test different player behaviors against the puzzle.
//
// ⚠️  This is a DESIGN PROTOTYPE — values here will inform gameLogic.js Bond impl.

import fs from 'fs';
import path from 'path';

// ── BOND MECHANIC PARAMETERS (tuning dials) ──────────────────────────────────
//
// These are the knobs we tune to make the puzzle feel right.
// See the targets section for what "right" means.
//
const BOND = {
  MAX:                    100,    // ceiling per companion
  PER_INTERACTION:        4,      // bond gained per interaction action
  INTERACTION_COOLDOWN:   300,    // 5 min between interactions of same kind
  INTERACTION_TYPES:      4,      // 4 interactions per companion (feed/play/trip/etc)
  PER_DUNGEON_CLEAR:      3,      // bond gained per *full dungeon clear* (not per floor)
  // Power bonus formula on matching-disposition dungeon:
  // bonus = bond × MATCH_MULTIPLIER
  MATCH_MULTIPLIER:       10,     // bond=100 + matching disposition = +1000 power
  MISMATCH_MULTIPLIER:    0,      // strict: wrong companion disposition = no bonus
};

// Companion → fixed disposition. This is who they are, not a meter.
const COMPANION_DISPOSITION = {
  warrior:  'bold',
  scholar:  'cunning',
  monk:     'calm',
  merchant: 'wild',
};

// ── PACING TARGETS ────────────────────────────────────────────────────────────
//
// What "balanced" looks like, expressed as player experience.
// One game tick = 1 real-time second.
//
const TARGETS = {
  ttc: {
    'Dark Forest':    { min: 900,  max: 1800,   label: '15–30 min'  },
    'Ancient Ruins':  { min: 1800, max: 3600,   label: '30–60 min'  },
    'Sunken Citadel': { min: 5400, max: 10800,  label: '90–180 min' },
    // Hollow Reach: the bond wall lives here. Time-to-clear assumes the player
    // has worked out the puzzle by mid-dungeon and isn't fighting it forever.
    'Hollow Reach':   { min: 6000, max: 9000,   label: '100–150 min' },
  },
  fails: {
    'Dark Forest':    { good: 8,  ceiling: 15 },
    'Ancient Ruins':  { good: 15, ceiling: 25 },
    'Sunken Citadel': { good: 25, ceiling: 40 },
    'Hollow Reach':   { good: 35, ceiling: 50 },
  },
  perFloorCeiling: 8,
  wallExpectedFails: { min: 3, max: 8 },

  // Bond-specific targets — the *puzzle* part of Hollow Reach
  bond: {
    // Naive (no bond engagement) should be unable to clear the wall.
    // Stuck floor: somewhere in 4-6 range, never clears.
    naiveMustFailBy:        6,
    // Curious player who picked the wrong companion should also stall, similar place.
    wrongCompanionMustFailBy: 6,
    // Curious player who got lucky / Solved player should clear in target window.
    solvedMustClear:        true,
    // From first wall encounter to wall clear, target window for solved-player
    solvedWallSolveTime:    { min: 1800, max: 3600, label: '30–60 min' },
  },
};

// ── GAME DATA (mirrors gameData.js) ───────────────────────────────────────────

const TRAINING = {
  combat:     { stats: { strength: 1, vitality: 0.5 } },
  magic:      { stats: { intelligence: 1, agility: 0.5 } },
  meditation: { stats: { focus: 2 } },
};

const DUNGEONS = [
  { name: 'Dark Forest',    floors: 10, unlockLevel: 1,
    monsterHP: [40, 65, 95, 130, 175, 230, 295, 370, 455, 550],
    rewards: { gold: 12, xp: 15 } },
  { name: 'Ancient Ruins',  floors: 10, unlockLevel: 5,
    monsterHP: [600, 700, 800, 950, 1100, 1250, 1400, 1550, 1750, 2000],
    rewards: { gold: 30, xp: 40 } },
  { name: 'Sunken Citadel', floors: 12, unlockLevel: 10,
    monsterHP: [2000, 2200, 2450, 2700, 3000, 3350, 3700, 4100, 4500, 4950, 5400, 5900],
    rewards: { gold: 80, xp: 80 } },
  // Hollow Reach: bond-walled dungeon. HP curve raised to match new gear/stat scaling.
  // - "A place of cliffs and predators" — wants Bold disposition (Warrior).
  // - fl1-3 passable with raw power (entry feel — player still feels strong)
  // - fl4-6 wall starts: bond bonus closes a noticeable gap
  // - fl7-12 require near-max bond + matching companion. Naive hits a hard ceiling.
  { name: 'Hollow Reach',   floors: 12, unlockLevel: 16,
    preferredDisposition: 'bold',
    flavor: 'A place of cliffs and predators. Only the bold press on.',
    monsterHP: [5000, 5300, 5600, 6000, 6400, 6900, 7400, 7900, 8500, 9100, 9800, 10500],
    rewards: { gold: 150, xp: 150 } },
];

const WEAPONS = [
  { id: 'sword',            str: 10,             cost: 100,    lvReq: 1  },
  { id: 'reinforced_sword', str: 15,             cost: 250,    lvReq: 5  },
  { id: 'staff',            int: 15,             cost: 250,    lvReq: 5  },
  { id: 'balanced_staff',   str: 5, int: 10,     cost: 250,    lvReq: 5  },
  { id: 'iron_warblade',    str: 25,             cost: 1200,   lvReq: 7  },
  { id: 'mystic_staff',     int: 25,             cost: 1200,   lvReq: 8  },
  { id: 'greatsword',       str: 40,             cost: 3500,   lvReq: 10 },
  { id: 'champion_sword',   str: 65,             cost: 8000,   lvReq: 12 },
  { id: 'war_axe',          str: 90,             cost: 18000,  lvReq: 13 },
  { id: 'runic_blade',      str: 140,            cost: 45000,  lvReq: 15 },
  { id: 'arcane_tome',      int: 140,            cost: 45000,  lvReq: 15 },
  { id: 'void_reaper',      str: 220,            cost: 120000, lvReq: 18 },
  { id: 'abyssal_core',     int: 220,            cost: 120000, lvReq: 18 },
];

const ARMORS = [
  { id: 'leather',         vit: 20,  cost: 100,    lvReq: 1  },
  { id: 'chain',           vit: 40,  cost: 300,    lvReq: 5  },
  { id: 'studded_leather', vit: 70,  cost: 1000,   lvReq: 7  },
  { id: 'plate',           vit: 110, cost: 3000,   lvReq: 10 },
  { id: 'guardian_plate',  vit: 160, cost: 10000,  lvReq: 13 },
  { id: 'dragon_scale',    vit: 250, cost: 35000,  lvReq: 15 },
  { id: 'titan_armor',     vit: 400, cost: 90000,  lvReq: 18 },
];

// Synergy thresholds — keep in sync with gameLogic.js
const WARRIOR_SWORD_IDS  = ['sword', 'reinforced_sword', 'iron_warblade', 'greatsword',
                             'champion_sword', 'war_axe', 'runic_blade', 'void_reaper'];
const SCHOLAR_STAFF_IDS  = ['staff', 'balanced_staff', 'mystic_staff', 'arcane_tome', 'abyssal_core'];
const WARRIOR_STR_THRESH = 100;
const SCHOLAR_INT_THRESH = 50;
const SYNERGY_STR_BONUS  = 0.5;  // Warrior + sword: 1.5× total
const SYNERGY_INT_BONUS  = 0.8;  // Scholar + staff: 1.8× total

// ── GAME LOGIC (mirrors gameLogic.js v2) ──────────────────────────────────────

const BATTLE_THRESHOLD     = 0.65;
const FOCUS_REVEAL_INT     = 100;
const FOCUS_DECAY          = 1;
const DUNGEON_CAP_BASE     = 30;
const DUNGEON_CAP_STEP     = 30;

const BASE_STATE = {
  level: 1, xp: 0,
  strength: 15, intelligence: 15, vitality: 15, agility: 15, focus: 0,
  gold: 100,
  currentActivity: null, trainingActivity: null,
  currentDungeon: null, currentFloor: 0, combatTimer: 0,
  ownedWeapons: [], ownedArmors: [],
  equippedWeapon: null, equippedArmor: null,
  companions: [],
  dungeonProgress: [0, 0, 0, 0],
  focusDiscovered: false,
  totalDungeonFailures: 0,
  dungeonFailures: {},  // "dungeonIdx-floor" → count, used by Late-Solved strategy
  tick: 0,
  // BOND state per companion
  bond: { warrior: 0, scholar: 0, monk: 0, merchant: 0 },
  // Per-interaction-type cooldowns: lastInteraction[companion][type] = tick
  lastInteraction: {
    warrior:  { 0: -9999, 1: -9999, 2: -9999, 3: -9999 },
    scholar:  { 0: -9999, 1: -9999, 2: -9999, 3: -9999 },
    monk:     { 0: -9999, 1: -9999, 2: -9999, 3: -9999 },
    merchant: { 0: -9999, 1: -9999, 2: -9999, 3: -9999 },
  },
};

function xpForLevel(level) {
  return Math.floor(100 * Math.pow(1.5, level - 1));
}

function getWeapon(id) { return WEAPONS.find(w => w.id === id) ?? null; }
function getArmor(id)  { return ARMORS.find(a  => a.id === id) ?? null; }

function getDungeonCapBonus(s) {
  return s.dungeonProgress.reduce((sum, floorsCleared, i) => {
    const d = DUNGEONS[i]; if (!d) return sum;
    const full = DUNGEON_CAP_BASE + i * DUNGEON_CAP_STEP;
    const frac = Math.min(1, floorsCleared / d.floors);
    return sum + Math.floor(full * frac);
  }, 0);
}

function getCapPenalty(stat, effectiveCap) {
  if (effectiveCap <= 0) return 0;
  if (stat >= effectiveCap) return 0;
  return 1 - (stat / effectiveCap);
}

function calcPower(s, dungeonIdx = null) {
  const w = getWeapon(s.equippedWeapon);
  const a = getArmor(s.equippedArmor);
  const wSTR = w?.str ?? 0;
  const wINT = w?.int ?? 0;
  const aVIT = a?.vit ?? 0;

  let power = s.strength + s.intelligence + s.vitality + s.agility + wSTR + wINT + aVIT;

  const hasWarriorSword = s.companions.includes('warrior')
    && w && WARRIOR_SWORD_IDS.includes(w.id)
    && s.strength > WARRIOR_STR_THRESH;
  if (hasWarriorSword) power += (s.strength + wSTR) * SYNERGY_STR_BONUS;

  const hasScholarStaff = s.companions.includes('scholar')
    && w && SCHOLAR_STAFF_IDS.includes(w.id)
    && s.intelligence > SCHOLAR_INT_THRESH;
  if (hasScholarStaff) power += (s.intelligence + wINT) * SYNERGY_INT_BONUS;

  // BOND bonus: only matters when entering a dungeon with a preferredDisposition
  // and a matching active companion is present. Caller passes dungeonIdx to enable.
  if (dungeonIdx !== null) {
    const d = DUNGEONS[dungeonIdx];
    if (d?.preferredDisposition) {
      for (const compId of s.companions) {
        const disp = COMPANION_DISPOSITION[compId];
        const bond = s.bond[compId] || 0;
        if (disp === d.preferredDisposition) {
          power += bond * BOND.MATCH_MULTIPLIER;
        } else {
          power += bond * BOND.MISMATCH_MULTIPLIER;
        }
      }
    }
  }

  return power;
}

function calcPowerBreakdown(s, dungeonIdx = null) {
  const w = getWeapon(s.equippedWeapon);
  const a = getArmor(s.equippedArmor);
  const base    = s.strength + s.intelligence + s.vitality + s.agility;
  const gear    = (w?.str ?? 0) + (w?.int ?? 0) + (a?.vit ?? 0);
  const total   = calcPower(s, dungeonIdx);

  // Compute bond contribution separately for visibility
  let bondPower = 0;
  if (dungeonIdx !== null) {
    const d = DUNGEONS[dungeonIdx];
    if (d?.preferredDisposition) {
      for (const compId of s.companions) {
        const disp = COMPANION_DISPOSITION[compId];
        const bond = s.bond[compId] || 0;
        if (disp === d.preferredDisposition) bondPower += bond * BOND.MATCH_MULTIPLIER;
        else                                  bondPower += bond * BOND.MISMATCH_MULTIPLIER;
      }
    }
  }
  const synergy = total - base - gear - bondPower;
  return { base, gear, synergy, bond: bondPower, total };
}

// Interaction processing — called when strategy returns an INTERACT action.
// Each companion has 4 interaction types (0-3). Each type has its own cooldown.
function processInteraction(s, companion, type) {
  if (!s.companions.includes(companion)) return s;
  const cd = s.lastInteraction[companion]?.[type];
  if (cd === undefined) return s;
  if (s.tick - cd < BOND.INTERACTION_COOLDOWN) return s;

  const newBond = Math.min(BOND.MAX, (s.bond[companion] || 0) + BOND.PER_INTERACTION);
  return {
    ...s,
    bond: { ...s.bond, [companion]: newBond },
    lastInteraction: {
      ...s.lastInteraction,
      [companion]: { ...s.lastInteraction[companion], [type]: s.tick },
    },
  };
}

function monsterHP(d, floor) {
  return d.monsterHP
    ? (d.monsterHP[floor] ?? d.monsterHP[d.monsterHP.length - 1])
    : d.baseMonsterHP * Math.pow(floor + 1, 1.3);
}

function needForFloor(d, floor) {
  return Math.ceil(monsterHP(d, floor) * BATTLE_THRESHOLD);
}

function processTraining(s) {
  const activity = TRAINING[s.trainingActivity];
  if (!activity) return s;
  let ns = { ...s };
  // baseMulti: reduced from 0.1 to 0.075 to slow late-game stat runaway.
  // At level 15: was 2.5×, now 2.125×. Mild slowdown, lets new HP curves remain relevant.
  const baseMulti = 1 + (s.level * 0.075);

  if (s.trainingActivity === 'meditation') {
    ns.focus = Math.min(30, s.focus + (2 * baseMulti));
    return ns;
  }

  const focusBonus = s.focus >= 21 ? 1.5 : s.focus >= 11 ? 1.4 : s.focus > 0 ? 1.3 : 1;
  const totalMulti = baseMulti * focusBonus;
  const baseCap    = 60 + (s.level * 10);
  const focusBon   = s.focus > 0 ? s.focus * 2.5 : 0;
  const dungBon    = getDungeonCapBonus(s);
  const effectCap  = baseCap + focusBon + dungBon;

  Object.entries(activity.stats).forEach(([stat, base]) => {
    const penalty = getCapPenalty(s[stat], effectCap);
    ns[stat] = s[stat] + base * totalMulti * penalty;
  });

  if (!s.focusDiscovered && ns.intelligence >= FOCUS_REVEAL_INT) ns.focusDiscovered = true;
  if (s.focus > 0) ns.focus = Math.max(0, s.focus - FOCUS_DECAY);

  return ns;
}

function processDungeon(s) {
  const d = DUNGEONS[s.currentDungeon];
  if (!d) return s;
  let ns = { ...s };

  if (s.combatTimer < 3) { ns.combatTimer++; return ns; }
  ns.combatTimer = 0;

  const floor   = s.currentFloor;
  // Dungeon-aware power calc — applies bond bonus for matching disposition
  const power   = calcPower(s, s.currentDungeon);
  const hp      = monsterHP(d, floor);
  const success = power >= hp * BATTLE_THRESHOLD;
  const goldM   = s.companions.includes('merchant') ? 2 : 1;

  if (success) {
    const gold = Math.floor(d.rewards.gold * (floor + 1) * 1.2 * goldM);
    const xp   = Math.floor(d.rewards.xp   * (floor + 1));
    ns.gold = s.gold + gold;
    ns.xp   = s.xp + xp;
    ns.currentFloor = floor + 1;
    ns.dungeonProgress = [...s.dungeonProgress];
    if (floor + 1 > s.dungeonProgress[s.currentDungeon])
      ns.dungeonProgress[s.currentDungeon] = floor + 1;
    // Bond reward only on full dungeon clear (not per floor) — keeps clearing
    // dungeons from accidentally maxing bond on all companions
    if (floor + 1 >= d.floors) {
      const newBond = { ...s.bond };
      for (const compId of s.companions) {
        newBond[compId] = Math.min(BOND.MAX, (newBond[compId] || 0) + BOND.PER_DUNGEON_CLEAR);
      }
      ns.bond = newBond;
      ns.currentActivity = null; ns.currentDungeon = null; ns.currentFloor = 0;
    }
  } else {
    ns.totalDungeonFailures++;
    const failKey = `${s.currentDungeon}-${floor}`;
    ns.dungeonFailures = { ...s.dungeonFailures, [failKey]: (s.dungeonFailures[failKey] || 0) + 1 };
    ns.currentActivity = null; ns.currentDungeon = null; ns.currentFloor = 0;
  }

  while (ns.xp >= xpForLevel(ns.level))
    ns = { ...ns, level: ns.level + 1, xp: ns.xp - xpForLevel(ns.level) };

  return ns;
}

function gameTick(s) {
  let ns = { ...s, tick: s.tick + 1 };
  if (ns.currentActivity === 'training' && ns.trainingActivity) ns = processTraining(ns);
  else if (ns.currentActivity === 'dungeon' && ns.currentDungeon !== null) ns = processDungeon(ns);
  return ns;
}

// ── AUTO EQUIP / RECRUIT ──────────────────────────────────────────────────────

function autoEquip(s, weaponPriority) {
  let ns = s;
  for (const id of weaponPriority) {
    const w = getWeapon(id); if (!w || ns.level < w.lvReq) continue;
    if (ns.ownedWeapons.includes(id)) {
      if (ns.equippedWeapon !== id) ns = { ...ns, equippedWeapon: id };
      break;
    }
    if (ns.gold >= w.cost) {
      ns = { ...ns, gold: ns.gold - w.cost, equippedWeapon: id, ownedWeapons: [...ns.ownedWeapons, id] };
      break;
    }
  }
  for (const id of ['titan_armor','dragon_scale','guardian_plate','plate','studded_leather','chain','leather']) {
    const a = getArmor(id); if (!a || ns.level < a.lvReq) continue;
    if (ns.ownedArmors.includes(id)) {
      if (ns.equippedArmor !== id) ns = { ...ns, equippedArmor: id };
      break;
    }
    if (ns.gold >= a.cost) {
      ns = { ...ns, gold: ns.gold - a.cost, equippedArmor: id, ownedArmors: [...ns.ownedArmors, id] };
      break;
    }
  }
  return ns;
}

function autoRecruitCompanions(s, wantedCompanions) {
  let ns = s;
  for (const id of wantedCompanions) {
    if (ns.companions.includes(id)) continue;
    const unlocked =
      (id === 'warrior'  && ns.dungeonProgress[0] >= 10) ||
      (id === 'scholar'  && ns.dungeonProgress[1] >= 10) ||
      (id === 'merchant' && ns.dungeonProgress[1] >= 10) ||
      (id === 'monk'     && ns.level >= 15);
    if (unlocked) ns = { ...ns, companions: [...ns.companions, id] };
  }
  return ns;
}

// ── STRATEGIES ────────────────────────────────────────────────────────────────

function targetDungeon(s) {
  for (let i = DUNGEONS.length - 1; i >= 0; i--)
    if (s.level >= DUNGEONS[i].unlockLevel && s.dungeonProgress[i] < DUNGEONS[i].floors) return i;
  return null;
}

function targetDungeonProgressive(s) {
  for (let i = 0; i < DUNGEONS.length; i++)
    if (s.level >= DUNGEONS[i].unlockLevel && s.dungeonProgress[i] < DUNGEONS[i].floors) return i;
  return null;
}

// Helper: pick what to train. balanceStats=true means we keep STR and INT in step
// (player notices one is way behind and switches). Otherwise alternates by tick.
function pickTraining(s, balanceStats) {
  // Below level 5, no meditation
  if (s.level < 5) {
    if (balanceStats && s.intelligence < s.strength * 0.85) return 'magic';
    return s.tick % 60 < 30 ? 'combat' : 'magic';
  }
  // Level 5+: focus rhythm
  if (s.trainingActivity !== 'meditation' && s.focus <= 2) return 'meditation';
  if (s.trainingActivity === 'meditation' && s.focus < 28) return 'meditation';
  // Focus is high, do active training
  if (balanceStats && s.intelligence < s.strength * 0.85) return 'magic';
  if (balanceStats && s.strength < s.intelligence * 0.85) return 'combat';
  return s.tick % 60 < 30 ? 'combat' : 'magic';
}

function ensureTraining(s, balanceStats) {
  const want = pickTraining(s, balanceStats);
  if (s.currentActivity !== 'training' || s.trainingActivity !== want)
    return { type: 'START_TRAINING', activity: want };
  return null;
}

// Real players don't bash the same dungeon every 60 ticks — they train until they feel
// stronger, then try again. We approximate "feel stronger" as: power has grown ≥5% since
// last attempt, or 240 ticks (4 minutes) have passed.
function makeRetryGate() {
  let lastAttemptTick = -9999;
  let lastAttemptPower = 0;
  return (s, currentPower) => {
    if (s.tick - lastAttemptTick < 60) return false;  // hard cooldown: 60 ticks min
    const grew  = currentPower >= lastAttemptPower * 1.05;
    const stale = s.tick - lastAttemptTick >= 240;
    if (grew || stale) {
      lastAttemptTick = s.tick;
      lastAttemptPower = currentPower;
      return true;
    }
    return false;
  };
}

// ── BOND STRATEGIES ───────────────────────────────────────────────────────────
//
// Three strategies test whether the Bond wall is a real puzzle:
//   - Naive: ignores companions entirely beyond initial recruit. Should hit wall hard.
//   - Curious: befriends one companion (random pick). Sometimes lucky, sometimes not.
//   - Solved: reads the dungeon flavor, picks the right companion, focuses bond there.

// Helper: try to interact with a companion. Returns INTERACT action if cooldown allows.
function tryInteract(s, companion) {
  if (!s.companions.includes(companion)) return null;
  if (!s.lastInteraction[companion]) return null;
  // Find any interaction type that's off cooldown
  for (let type = 0; type < BOND.INTERACTION_TYPES; type++) {
    const cd = s.lastInteraction[companion][type];
    if (s.tick - cd >= BOND.INTERACTION_COOLDOWN) {
      return { type: 'INTERACT', companion, interactionType: type };
    }
  }
  return null;
}

// Naive: never interacts. Brings 3 companions for max synergy.
function makeNaiveBondStrategy() {
  const retry = makeRetryGate();
  return s => {
    if (s.currentActivity === 'dungeon') return null;
    const td = targetDungeonProgressive(s);
    if (td !== null && retry(s, calcPower(s, td)))
      return { type: 'START_DUNGEON', dungeon: td };
    return ensureTraining(s, true);
  };
}

// Curious: picks the FIRST unlocked companion (always Warrior in current unlock order)
// and interacts with them whenever possible. Doesn't read dungeon flavor.
// In the current setup this means Curious will actually LUCK INTO the right answer
// for Hollow Reach (Warrior=Bold), so we need a "wrong-curious" variant too.
function makeCuriousBondStrategy(favoredCompanion = 'warrior') {
  const retry = makeRetryGate();
  return s => {
    if (s.currentActivity === 'dungeon') return null;
    // Always try to interact with favored companion if possible
    const interact = tryInteract(s, favoredCompanion);
    if (interact) return interact;
    const td = targetDungeonProgressive(s);
    if (td !== null && retry(s, calcPower(s, td)))
      return { type: 'START_DUNGEON', dungeon: td };
    return ensureTraining(s, true);
  };
}

// Late-Solved: the realistic puzzle-solving player. Doesn't interact during DF/AR/SC.
// Once Hollow Reach starts giving them trouble (failed fl5+ at least 3 times),
// they read the dungeon flavor, identify the matching companion, and start
// interacting. This measures the "from first wall encounter to wall clear" time
// — the actual puzzle-solving experience.
function makeLateSolvedBondStrategy() {
  const retry = makeRetryGate();
  let solved = false;
  let failsAtHR = 0;
  return s => {
    if (s.currentActivity === 'dungeon') return null;

    // Detect the moment we've hit the wall enough times to start solving
    if (!solved) {
      const hrFails = Object.entries(s.dungeonFailures || {})
        .filter(([k]) => k.startsWith('3-'))
        .reduce((sum, [_, c]) => sum + c, 0);
      // Once we've failed Hollow Reach floors 5 times, start interacting
      if (hrFails >= 5) solved = true;
    }

    if (solved) {
      // Find matching companion and interact
      let target = 'warrior';
      for (const d of DUNGEONS) {
        if (d.preferredDisposition) {
          const match = Object.entries(COMPANION_DISPOSITION)
            .find(([_, disp]) => disp === d.preferredDisposition);
          if (match) target = match[0];
          break;
        }
      }
      const interact = tryInteract(s, target);
      if (interact) return interact;
    }

    const td = targetDungeonProgressive(s);
    if (td !== null && retry(s, calcPower(s, td)))
      return { type: 'START_DUNGEON', dungeon: td };
    return ensureTraining(s, true);
  };
}

// ── SIMULATION ────────────────────────────────────────────────────────────────

function runSimulation(strategyFn, {
  label,
  maxTicks = 25000,
  weaponPriority = ['void_reaper','runic_blade','war_axe','champion_sword','greatsword','iron_warblade','reinforced_sword','sword'],
  wantedCompanions = ['warrior','scholar','merchant','monk'],
} = {}) {
  let s = { ...BASE_STATE };
  const events = [];
  const failCounts = {};
  // dungeon-name → { startTick, fails, cleared, clearTick }
  const ttcMetrics = {};
  for (const d of DUNGEONS) ttcMetrics[d.name] = { startTick: null, fails: 0, cleared: false, clearTick: null };

  const STUCK = 25;
  let stuck = 0;
  let lastFailKey = null;

  function emit(type, extra) { events.push({ t: s.tick, type, ...extra }); }

  for (let i = 0; i < maxTicks; i++) {
    const prev = s;

    s = autoEquip(s, weaponPriority);
    s = autoRecruitCompanions(s, wantedCompanions);

    if (s.equippedWeapon !== prev.equippedWeapon || s.equippedArmor !== prev.equippedArmor) {
      const bd = calcPowerBreakdown(s);
      emit('equip', { weapon: s.equippedWeapon ?? 'none', armor: s.equippedArmor ?? 'none',
        gold: Math.floor(s.gold), power: Math.floor(bd.total),
        breakdown: { base: Math.floor(bd.base), gear: Math.floor(bd.gear), synergy: Math.floor(bd.synergy) } });
    }

    if (s.companions.length > prev.companions.length) {
      const newComp = s.companions.find(c => !prev.companions.includes(c));
      const bd = calcPowerBreakdown(s);
      emit('companion', { who: newComp, power: Math.floor(bd.total),
        breakdown: { base: Math.floor(bd.base), gear: Math.floor(bd.gear), synergy: Math.floor(bd.synergy) } });
    }

    const action = strategyFn(s);
    if (action?.type === 'START_TRAINING') {
      s = { ...s, currentActivity: 'training', trainingActivity: action.activity };
    } else if (action?.type === 'START_DUNGEON' && s.currentActivity !== 'dungeon') {
      const dName = DUNGEONS[action.dungeon].name;
      if (ttcMetrics[dName].startTick === null) ttcMetrics[dName].startTick = s.tick;
      s = { ...s, currentActivity: 'dungeon', currentDungeon: action.dungeon, currentFloor: 0, combatTimer: 0 };
    } else if (action?.type === 'INTERACT') {
      // Interactions don't take a tick of game time — they're "snap" actions
      // that happen between training ticks. Real game might want a small cooldown,
      // but for sim purposes we just bump bond + lastInteraction directly.
      s = processInteraction(s, action.companion, action.interactionType);
    }

    s = gameTick(s);

    if (s.level > prev.level) {
      const bd = calcPowerBreakdown(s);
      emit('level_up', { lv: s.level,
        str: Math.floor(s.strength), int: Math.floor(s.intelligence),
        vit: Math.floor(s.vitality), agi: Math.floor(s.agility),
        power: Math.floor(bd.total),
        breakdown: { base: Math.floor(bd.base), gear: Math.floor(bd.gear), synergy: Math.floor(bd.synergy) } });
    }

    if (s.focusDiscovered && !prev.focusDiscovered)
      emit('discovery', { what: 'focus', int: Math.floor(s.intelligence), power: Math.floor(calcPower(s)) });

    if (prev.currentActivity === 'dungeon' && prev.combatTimer === 3) {
      const d = DUNGEONS[prev.currentDungeon];
      const floor = prev.currentFloor;
      const power = Math.floor(calcPower(prev, prev.currentDungeon));
      const hp    = Math.floor(monsterHP(d, floor));
      const need  = needForFloor(d, floor);
      const bd    = calcPowerBreakdown(prev);

      const passed = s.currentFloor > prev.currentFloor ||
        (s.currentActivity === null && s.totalDungeonFailures === prev.totalDungeonFailures);

      if (passed && s.currentActivity === null) {
        emit('dungeon_clear', { dungeon: d.name, power, lv: s.level });
        ttcMetrics[d.name].cleared = true;
        ttcMetrics[d.name].clearTick = s.tick;
        stuck = 0; lastFailKey = null;
      } else if (passed) {
        emit('floor_pass', { dungeon: d.name, floor: floor + 1, power, hp,
          breakdown: { base: Math.floor(bd.base), gear: Math.floor(bd.gear), synergy: Math.floor(bd.synergy) } });
        stuck = 0; lastFailKey = null;
      } else if (s.totalDungeonFailures > prev.totalDungeonFailures) {
        const gap = need - power;
        const failKey = `${prev.currentDungeon}-${floor}`;
        failCounts[failKey] = (failCounts[failKey] || 0) + 1;
        ttcMetrics[d.name].fails++;
        emit('floor_fail', { dungeon: d.name, floor: floor + 1, power, hp, need, gap,
          failCount: failCounts[failKey], focus: Math.floor(prev.focus), focDisc: prev.focusDiscovered,
          breakdown: { base: Math.floor(bd.base), gear: Math.floor(bd.gear), synergy: Math.floor(bd.synergy) } });

        if (failKey === lastFailKey) stuck++;
        else { stuck = 1; lastFailKey = failKey; }
        if (stuck >= STUCK) {
          emit('stuck', { dungeon: d.name, floor: floor + 1, power, need, gap });
          break;
        }
      }
    }

    if (s.dungeonProgress.every((p, i) => p >= DUNGEONS[i].floors)) {
      emit('game_complete', { lv: s.level, power: Math.floor(calcPower(s)), ticks: s.tick });
      break;
    }
  }

  return { label, finalState: s, events, failCounts, ttcMetrics };
}

// ── ANALYSIS / TARGETS ────────────────────────────────────────────────────────

function checkTarget(value, range) {
  if (value < range.min) return 'TOO_FAST';
  if (value > range.max) return 'TOO_SLOW';
  return 'IN_RANGE';
}

function checkFails(value, range) {
  if (value <= range.good)    return 'GOOD';
  if (value <= range.ceiling) return 'ACCEPTABLE';
  return 'OVER';
}

function targetTag(status) {
  return ({
    IN_RANGE: '✓ in range', TOO_FAST: '⚡ too fast', TOO_SLOW: '✗ too slow',
    GOOD: '✓ good', ACCEPTABLE: '~ ok', OVER: '✗ over ceiling'
  })[status] || status;
}

function buildTargetsTable(results) {
  const lines = [];
  lines.push('');
  lines.push('═'.repeat(78));
  lines.push('  PACING TARGETS — actual vs intended');
  lines.push('═'.repeat(78));
  lines.push('  Targets are designer-set goals for player experience.');
  lines.push('  Time-to-clear: from first-entry tick to dungeon-cleared tick.');
  lines.push('  Fails: floor failures accumulated during the clearing run.');
  lines.push('');

  for (const result of results) {
    lines.push(`  ── ${result.label} ──`);
    for (const d of DUNGEONS) {
      const m = result.ttcMetrics[d.name];
      const tT = TARGETS.ttc[d.name];
      const fT = TARGETS.fails[d.name];
      if (!m.cleared) {
        lines.push(`    ${d.name.padEnd(16)}  not cleared in run  (started at t=${m.startTick ?? 'never'})`);
        continue;
      }
      const ttc = m.clearTick - m.startTick;
      const ttcStatus = checkTarget(ttc, tT);
      const failStatus = checkFails(m.fails, fT);
      lines.push(
        `    ${d.name.padEnd(16)}  ttc:${String(ttc).padStart(5)}t (~${String(Math.round(ttc/60)).padStart(3)}m)  ` +
        `target:${tT.label.padEnd(11)} ${targetTag(ttcStatus).padEnd(13)}  ` +
        `fails:${String(m.fails).padStart(3)} ${targetTag(failStatus)}`
      );
    }
    // Per-floor wall check
    const overWalls = Object.entries(result.failCounts)
      .filter(([_, c]) => c > TARGETS.perFloorCeiling)
      .map(([k, c]) => {
        const [d, f] = k.split('-').map(Number);
        return `${DUNGEONS[d].name} fl${f + 1} (${c} fails)`;
      });
    if (overWalls.length > 0) {
      lines.push(`    ✗ Floors over per-floor ceiling (${TARGETS.perFloorCeiling}): ${overWalls.join(', ')}`);
    } else {
      lines.push(`    ✓ All walls under per-floor ceiling (${TARGETS.perFloorCeiling})`);
    }
    lines.push('');
  }

  return lines.join('\n');
}

function analyzeRun({ finalState: s, events, failCounts }) {
  const issues = [];
  const notes  = [];

  for (const e of events.filter(e => e.type === 'companion')) {
    if (e.breakdown.synergy > 0) {
      const pct = Math.round(e.breakdown.synergy / e.breakdown.total * 100);
      if (pct > 30) issues.push(`⚠  ${e.who} synergy = ${pct}% of total power at tick ${e.t} — likely too strong`);
      else          notes.push(`✓  ${e.who} synergy = ${pct}% of total power at tick ${e.t} — reasonable`);
    }
  }

  for (const [key, count] of Object.entries(failCounts)) {
    const [dIdx, floor] = key.split('-').map(Number);
    const d = DUNGEONS[dIdx];
    const need = needForFloor(d, floor);
    if (count >= 5)  notes.push(`⚑  Wall: ${d.name} fl${floor + 1} (need ${need}) — ${count} fails`);
    if (count >= 12) issues.push(`⚠  Excessive grind: ${d.name} fl${floor + 1} needed ${count} attempts`);
  }

  const complete = events.find(e => e.type === 'game_complete');
  if (complete) notes.push(`✓  Game completed at tick ${complete.ticks} (level ${complete.lv})`);
  else          issues.push(`⚠  Did not complete within ${s.tick} ticks`);

  const focDisc = events.find(e => e.type === 'discovery' && e.what === 'focus');
  if (focDisc) {
    if (focDisc.t < 500) issues.push(`⚠  Focus discovered very early (tick ${focDisc.t})`);
    else                  notes.push(`✓  Focus discovered at tick ${focDisc.t}`);
  } else                  issues.push(`⚠  Focus never discovered`);

  return { issues, notes };
}

// ── REPORT ────────────────────────────────────────────────────────────────────

function buildReport(results) {
  const lines = [];
  lines.push('═'.repeat(78));
  lines.push('  CHRONICLE OF POWER — BOND WALL SIMULATION');
  lines.push(`  Generated: ${new Date().toISOString()}`);
  lines.push('═'.repeat(78));

  // Targets summary up front
  lines.push(buildTargetsTable(results));

  // Power ceiling reference
  lines.push('POWER CEILING REFERENCE');
  lines.push('─'.repeat(78));
  lines.push('  Max achievable power per level. Cap = 60 + level*10 + dungeon-bonus + focus-bonus.');
  lines.push('  Dungeon bonuses: DF +30, AR +60, SC +90 (full clears).');
  lines.push('');
  for (const lv of [1, 5, 8, 10, 13, 15, 18]) {
    const baseCap = 60 + lv * 10;
    const bestW = [...WEAPONS].reverse().find(w => w.lvReq <= lv);
    const bestA = [...ARMORS].reverse().find(a => a.lvReq <= lv);
    const wB = (bestW?.str ?? 0) + (bestW?.int ?? 0);
    const aB = bestA?.vit ?? 0;
    const baseAtCap = baseCap * 4;
    const gearAtCap = baseAtCap + wB + aB;
    lines.push(`  Lv${String(lv).padStart(2)}  cap:${String(baseCap).padStart(3)}  base:${String(baseAtCap).padStart(4)}  +gear:${String(gearAtCap).padStart(4)}  [${bestW?.id ?? 'none'} / ${bestA?.id ?? 'none'}]`);
  }

  for (const result of results) {
    const { label, finalState: s, events } = result;
    const analysis = analyzeRun(result);

    lines.push('');
    lines.push('═'.repeat(78));
    lines.push(`  ${label}`);
    lines.push('═'.repeat(78));

    const failCountsLocal = {};
    for (const e of events) {
      const t = String(e.t).padStart(6);
      switch (e.type) {
        case 'level_up':
          lines.push(`  t=${t}  LV${String(e.lv).padStart(2)}  power:${e.power}  [b:${e.breakdown.base} g:${e.breakdown.gear} s:${e.breakdown.synergy}]  STR:${e.str} INT:${e.int} VIT:${e.vit} AGI:${e.agi}`);
          break;
        case 'equip':
          lines.push(`  t=${t}  EQUIP   ${e.weapon} / ${e.armor}  power:${e.power}  [b:${e.breakdown.base} g:${e.breakdown.gear} s:${e.breakdown.synergy}]  (${e.gold}g)`);
          break;
        case 'companion':
          lines.push(`  t=${t}  RECRUIT ${e.who}  power:${e.power}  [b:${e.breakdown.base} g:${e.breakdown.gear} s:${e.breakdown.synergy}]`);
          break;
        case 'discovery':
          lines.push(`\n  t=${t}  ★ FOCUS DISCOVERED  INT:${e.int}  power:${e.power}\n`);
          break;
        case 'floor_fail': {
          const k = `${e.dungeon}-${e.floor}`;
          failCountsLocal[k] = (failCountsLocal[k] || 0) + 1;
          const c = failCountsLocal[k];
          if (c === 1 || c % 3 === 0) {
            const tag = c === 1 ? '      ' : `(x${c})`.padEnd(6);
            lines.push(`  t=${t}  FAIL    ${e.dungeon} fl${e.floor} ${tag}  power:${e.power} need:${e.need} gap:${e.gap}  focus:${e.focus}`);
          }
          break;
        }
        case 'floor_pass':
          if (!failCountsLocal[`${e.dungeon}-${e.floor}-passed`]) {
            failCountsLocal[`${e.dungeon}-${e.floor}-passed`] = true;
            lines.push(`  t=${t}  PASS    ${e.dungeon} fl${e.floor}  power:${e.power} hp:${e.hp}`);
          }
          break;
        case 'dungeon_clear':
          lines.push(`\n  t=${t}  ✦ CLEARED  ${e.dungeon}  power:${e.power}  lv:${e.lv}\n`);
          break;
        case 'stuck':
          lines.push(`\n  t=${t}  ⛔ STUCK — ${e.dungeon} fl${e.floor}  power:${e.power}  need:${e.need}  gap:${e.gap}\n`);
          break;
        case 'game_complete':
          lines.push(`\n  t=${t}  ✦✦ GAME COMPLETE  lv:${e.lv}  power:${e.power}\n`);
          break;
      }
    }

    const bd = calcPowerBreakdown(s);
    lines.push('');
    lines.push('─'.repeat(78));
    lines.push('  SUMMARY');
    lines.push('─'.repeat(78));
    lines.push(`  Ticks:        ${s.tick}  (~${Math.round(s.tick / 60)} min)`);
    lines.push(`  Level:        ${s.level}`);
    lines.push(`  Power:        ${Math.floor(bd.total)}  [base:${Math.floor(bd.base)} gear:${Math.floor(bd.gear)} syn:${Math.floor(bd.synergy)}]`);
    lines.push(`  Stats:        STR:${Math.floor(s.strength)} INT:${Math.floor(s.intelligence)} VIT:${Math.floor(s.vitality)} AGI:${Math.floor(s.agility)}`);
    lines.push(`  Equipment:    ${s.equippedWeapon ?? 'none'} / ${s.equippedArmor ?? 'none'}`);
    lines.push(`  Companions:   ${s.companions.join(', ') || 'none'}`);
    lines.push(`  Progress:     DF:${s.dungeonProgress[0]}/10  AR:${s.dungeonProgress[1]}/10  SC:${s.dungeonProgress[2]}/12  HR:${s.dungeonProgress[3]}/12`);
    lines.push(`  Bond:         W:${s.bond.warrior}  S:${s.bond.scholar}  Mo:${s.bond.monk}  Me:${s.bond.merchant}`);
    lines.push(`  Gold:         ${Math.floor(s.gold)}`);
    lines.push(`  Total fails:  ${s.totalDungeonFailures}`);
    lines.push('');
    lines.push('  BALANCE NOTES');
    lines.push('─'.repeat(78));
    analysis.notes.forEach(n => lines.push(`  ${n}`));
    analysis.issues.forEach(i => lines.push(`  ${i}`));
    if (analysis.notes.length === 0 && analysis.issues.length === 0) lines.push('  (nothing flagged)');
    lines.push('─'.repeat(78));
  }
  return lines.join('\n');
}

// ── RUN & SAVE ────────────────────────────────────────────────────────────────

// Need higher tick budget — Hollow Reach is the 4th dungeon
const results = [
  runSimulation(makeNaiveBondStrategy(),    { label: 'N: Naive          (no companion interactions, brings 3 for synergy)',    maxTicks: 40000 }),
  runSimulation(makeCuriousBondStrategy('warrior'), { label: 'C: Curious-Warrior (befriends Warrior — happens to match Hollow Reach)', maxTicks: 40000 }),
  runSimulation(makeCuriousBondStrategy('scholar'), { label: 'C: Curious-Scholar (befriends Scholar — wrong companion for Hollow Reach)', maxTicks: 40000 }),
  runSimulation(makeLateSolvedBondStrategy(),       { label: 'L: Late-Solved      (figures out the puzzle after failing HR fl5+ 3 times)', maxTicks: 40000 }),
];

const report = buildReport(results);
console.log(report);

const outDir = 'sim-results';
if (!fs.existsSync(outDir)) fs.mkdirSync(outDir);
const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
fs.writeFileSync(path.join(outDir, 'bond-latest.txt'), report);
fs.writeFileSync(path.join(outDir, `bond-run-${ts}.txt`), report);
fs.writeFileSync(path.join(outDir, 'bond-latest.json'), JSON.stringify(results.map(r => ({
  label: r.label,
  summary: {
    ticks: r.finalState.tick, level: r.finalState.level,
    power: Math.floor(calcPower(r.finalState)),
    dungeonProgress: r.finalState.dungeonProgress,
    bond: r.finalState.bond,
    focusDiscovered: r.finalState.focusDiscovered,
  },
  ttcMetrics: r.ttcMetrics, events: r.events,
})), null, 2));
console.log(`\nSaved to: sim-results/bond-latest.txt  (and bond-run-${ts}.txt)`);
