// simulate.js — Chronicle of Power Balance Simulation (v2)
// Run with:  node simulate.js
// Output:    sim-results/latest.txt
//            sim-results/latest.json
//
// Mirrors src/gameData.js + src/gameLogic.js as of the v2 rebalance:
//   - Softcap floor at cap = 0.15, halves every 0.5× cap exceeded
//   - Battle threshold = 0.65
//   - Dungeon-gated stat cap bonus (DF +30, AR +60, SC +90)
//   - Synergy: Scholar+Staff = 1.8× INT, Warrior+Sword = 1.5× STR
//   - Smoothed AR/SC HP curves
//   - Focus reveals at INT 100, decays 1/tick
//   - Intermediate gear tiers at lv 7, 8, 12, 13
//
// ⚠️  KEEP IN SYNC with src/gameData.js and src/gameLogic.js.

import fs from 'fs';
import path from 'path';

// ── PACING TARGETS ────────────────────────────────────────────────────────────
//
// What "balanced" looks like, expressed as player experience.
// One game tick = 1 real-time second.
//
const TARGETS = {
  // Time-to-first-clear, per dungeon, in ticks
  // DF is the tutorial: long enough to teach the loop (training → gear → retry),
  // short enough that the player gets a clear "win" before the hidden mechanics start.
  ttc: {
    'Dark Forest':    { min: 900,  max: 1800,   label: '15–30 min'  },
    'Ancient Ruins':  { min: 1800, max: 3600,   label: '30–60 min'  },
    'Sunken Citadel': { min: 5400, max: 10800,  label: '90–180 min' },
  },
  // Total floor-fails accumulated during a clear of each dungeon.
  // DF is allowed more fails than I first thought — players are still learning what
  // training does, what gear does. Some floor-bouncing is part of the lesson.
  fails: {
    'Dark Forest':    { good: 8,  ceiling: 15 },
    'Ancient Ruins':  { good: 15, ceiling: 25 },
    'Sunken Citadel': { good: 25, ceiling: 40 },
  },
  // Hard ceiling: no single floor should require more than this many fails in a row
  perFloorCeiling: 8,
  // Walls are expected — but should resolve once the puzzle is found
  wallExpectedFails: { min: 3, max: 8 },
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
    // Now starts at 600 (clear gap from DF endgame 550), ends at 2000
    monsterHP: [600, 700, 800, 950, 1100, 1250, 1400, 1550, 1750, 2000],
    rewards: { gold: 30, xp: 40 } },
  { name: 'Sunken Citadel', floors: 12, unlockLevel: 1, unlockAfterDungeon: 1,
    // Unlock condition: AR fully cleared (dungeonProgress[1] >= 10), not a level gate.
    // Starts at 2000 (matches AR endgame, no overlap), ends at 5900.
    monsterHP: [2000, 2200, 2450, 2700, 3000, 3350, 3700, 4100, 4500, 4950, 5400, 5900],
    rewards: { gold: 80, xp: 80 } },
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
// Ticket 3 §3.2: raised 0.5 → 0.7 so the Warrior build can fully clear the
// Sunken Citadel at the Ascendant cultivation cap, matching the Scholar build.
const SYNERGY_STR_BONUS  = 0.7;  // Warrior + sword: 1.7× total
const SYNERGY_INT_BONUS  = 0.8;  // Scholar + staff: 1.8× total

// ── GAME LOGIC (mirrors gameLogic.js v2) ──────────────────────────────────────

const BATTLE_THRESHOLD     = 0.65;
const FOCUS_REVEAL_INT     = 150;   // updated: INT required to reveal Focus mechanic
const FOCUS_DECAY          = 1;
const DUNGEON_CAP_BASE     = 30;
const DUNGEON_CAP_STEP     = 30;
const STAT_HARD_CAP        = 300;   // Ticket 0.5 — absolute ceiling on STR/INT/VIT/AGI, rank 0

// Ticket 3 — cultivation ladder. Mirrors gameData.js's CULTIVATION exactly.
const CULTIVATION = {
  RANKS: [
    { id: 'body_tempering',  name: 'Body Tempering',  statCap: 300, qiCost:    0 },
    { id: 'qi_gathering',    name: 'Qi Gathering',    statCap: 350, qiCost:   40 },
    { id: 'qi_condensation', name: 'Qi Condensation', statCap: 400, qiCost:   90 },
    { id: 'foundation',      name: 'Foundation',      statCap: 450, qiCost:  180 },
    { id: 'core_formation',  name: 'Core Formation',  statCap: 500, qiCost:  340 },
    { id: 'nascent_soul',    name: 'Nascent Soul',    statCap: 575, qiCost:  620 },
    { id: 'ascendant',       name: 'Ascendant',       statCap: 650, qiCost: 1100 },
  ],
  QI_FLOOR_FLOOR: 3,
  QI_DUNGEON: 2,
  QI_FIRST_CLEAR_BONUS: 5,
};

function getStatCap(s) {
  return CULTIVATION.RANKS[s.cultivation?.rank ?? 0]?.statCap ?? STAT_HARD_CAP;
}

const BASE_STATE = {
  level: 1, xp: 0,
  strength: 15, intelligence: 15, vitality: 15, agility: 15, focus: 0,
  gold: 100,
  currentActivity: null, trainingActivity: null,
  currentDungeon: null, currentFloor: 0, combatTimer: 0,
  ownedWeapons: [], ownedArmors: [],
  equippedWeapon: null, equippedArmor: null,
  companions: [],
  dungeonProgress: [0, 0, 0],
  focusDiscovered: false,
  merchantDiscovered: false,
  totalDungeonFailures: 0,
  tick: 0,
  cultivation: { rank: 0, qi: 0, totalQiEarned: 0, qiFirstClears: [] },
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

function hasWarriorSynergy(s) {
  const w = getWeapon(s.equippedWeapon);
  return s.companions.includes('warrior') && !!w && WARRIOR_SWORD_IDS.includes(w.id) && s.strength > WARRIOR_STR_THRESH;
}
function hasScholarSynergy(s) {
  const w = getWeapon(s.equippedWeapon);
  return s.companions.includes('scholar') && !!w && SCHOLAR_STAFF_IDS.includes(w.id) && s.intelligence > SCHOLAR_INT_THRESH;
}

function calcPower(s) {
  const w = getWeapon(s.equippedWeapon);
  const a = getArmor(s.equippedArmor);
  const wSTR = w?.str ?? 0;
  const wINT = w?.int ?? 0;
  const aVIT = a?.vit ?? 0;

  let power = s.strength + s.intelligence + s.vitality + s.agility + wSTR + wINT + aVIT;

  if (hasWarriorSynergy(s)) power += (s.strength + wSTR) * SYNERGY_STR_BONUS;
  if (hasScholarSynergy(s)) power += (s.intelligence + wINT) * SYNERGY_INT_BONUS;

  return power;
}

function calcPowerBreakdown(s) {
  const w = getWeapon(s.equippedWeapon);
  const a = getArmor(s.equippedArmor);
  const base    = s.strength + s.intelligence + s.vitality + s.agility;
  const gear    = (w?.str ?? 0) + (w?.int ?? 0) + (a?.vit ?? 0);
  const total   = calcPower(s);
  const synergy = total - base - gear;
  return { base, gear, synergy, total };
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

  const hardCap = getStatCap(s);
  Object.entries(activity.stats).forEach(([stat, base]) => {
    const penalty = getCapPenalty(s[stat], effectCap);
    ns[stat] = Math.min(hardCap, s[stat] + base * totalMulti * penalty);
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
  const power   = calcPower(s);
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

    // Qi (Ticket 3) — mirrors gameLogic.js processDungeon exactly: only on a
    // successful clear, only in the Sunken Citadel, only floor 4+, no
    // multipliers, first-clear bonus per floor.
    if (s.currentDungeon === CULTIVATION.QI_DUNGEON) {
      const floor1 = floor + 1;
      const qiBase = Math.max(0, floor1 - CULTIVATION.QI_FLOOR_FLOOR);
      if (qiBase > 0) {
        const isFirst = !s.cultivation.qiFirstClears.includes(floor1);
        const qiGain = qiBase + (isFirst ? CULTIVATION.QI_FIRST_CLEAR_BONUS : 0);
        ns.cultivation = {
          ...s.cultivation,
          qi: s.cultivation.qi + qiGain,
          totalQiEarned: s.cultivation.totalQiEarned + qiGain,
          qiFirstClears: isFirst ? [...s.cultivation.qiFirstClears, floor1] : s.cultivation.qiFirstClears,
        };
      }
    }

    if (floor + 1 >= d.floors) {
      ns.currentActivity = null; ns.currentDungeon = null; ns.currentFloor = 0;
      // Mirrors gameLogic.js:638-648 — Merchant discovery on first dungeon
      // clear with Merchant active.
      if (!s.merchantDiscovered && s.companions.includes('merchant')) ns.merchantDiscovered = true;
    }
  } else {
    ns.totalDungeonFailures++;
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

function dungeonUnlocked(s, i) {
  const d = DUNGEONS[i];
  if (s.level < d.unlockLevel) return false;
  if (d.unlockAfterDungeon !== undefined &&
      s.dungeonProgress[d.unlockAfterDungeon] < DUNGEONS[d.unlockAfterDungeon].floors) return false;
  return true;
}

function targetDungeon(s) {
  for (let i = DUNGEONS.length - 1; i >= 0; i--)
    if (dungeonUnlocked(s, i) && s.dungeonProgress[i] < DUNGEONS[i].floors) return i;
  return null;
}

function targetDungeonProgressive(s) {
  for (let i = 0; i < DUNGEONS.length; i++)
    if (dungeonUnlocked(s, i) && s.dungeonProgress[i] < DUNGEONS[i].floors) return i;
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

function makeNaiveStrategy() {
  const retry = makeRetryGate();
  return s => {
    if (s.currentActivity === 'dungeon') return null;
    const td = targetDungeon(s);
    if (td !== null && retry(s, calcPower(s)))
      return { type: 'START_DUNGEON', dungeon: td };
    const want = s.tick % 60 < 30 ? 'combat' : 'magic';
    if (s.currentActivity !== 'training' || s.trainingActivity !== want)
      return { type: 'START_TRAINING', activity: want };
    return null;
  };
}

function makeFocusStrategy() {
  const retry = makeRetryGate();
  return s => {
    if (s.currentActivity === 'dungeon') return null;
    const td = targetDungeon(s);
    if (td !== null && retry(s, calcPower(s)))
      return { type: 'START_DUNGEON', dungeon: td };
    return ensureTraining(s, false);
  };
}

function makePlayerLikeStrategy() {
  const retry = makeRetryGate();
  return s => {
    if (s.currentActivity === 'dungeon') return null;
    const td = targetDungeonProgressive(s);
    if (td !== null && retry(s, calcPower(s)))
      return { type: 'START_DUNGEON', dungeon: td };
    return ensureTraining(s, true);  // balance stats
  };
}

// D: AFK — starts one training activity at tick 0 and never issues another
// action. Never enters a dungeon, never re-picks training, never meditates.
function makeAfkStrategy() {
  let started = false;
  return s => {
    if (started) return null;
    started = true;
    return { type: 'START_TRAINING', activity: 'combat' };
  };
}

// ── SIMULATION ────────────────────────────────────────────────────────────────

// Fingerprint of everything that counts as "progress." Used by the plateau
// detector below — if this string stops changing, the run has walled out.
function progressFingerprint(s) {
  return [
    Math.floor(s.strength), Math.floor(s.intelligence), Math.floor(s.vitality), Math.floor(s.agility),
    s.level, Math.floor(s.gold), s.dungeonProgress.join(','),
    s.cultivation.rank, Math.floor(s.cultivation.qi),
  ].join('|');
}

// Greedy auto-advance: spend Qi the instant the next rank is affordable.
// Approximates optimal play for simulation purposes — a real player might
// wait, but nothing in this game rewards holding Qi.
function autoAdvanceCultivation(s, emit) {
  let ns = s;
  while (true) {
    const nextIdx = ns.cultivation.rank + 1;
    const next = CULTIVATION.RANKS[nextIdx];
    if (!next || ns.cultivation.qi < next.qiCost) return ns;
    ns = {
      ...ns,
      cultivation: { ...ns.cultivation, rank: nextIdx, qi: ns.cultivation.qi - next.qiCost },
    };
    emit('cultivation_advance', { rank: nextIdx, name: next.name, statCap: next.statCap, qiSpent: next.qiCost });
  }
}

function runSimulation(strategyFn, {
  label,
  maxTicks = 200000,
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

  // Plateau detector: 20,000 consecutive ticks with no stat/level/gold/
  // dungeon-progress change ends the run early (Ticket 0.5 Part B target:
  // 200,000 ticks OR a 20,000-tick no-progress plateau, whichever first).
  const PLATEAU_LIMIT = 20000;
  let plateauFingerprint = progressFingerprint(s);
  let plateauTicks = 0;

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
    }

    s = gameTick(s);
    s = autoAdvanceCultivation(s, emit);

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

    if (s.merchantDiscovered && !prev.merchantDiscovered)
      emit('discovery', { what: 'merchant', power: Math.floor(calcPower(s)) });

    // Synergy-threshold-cross — not a real discovery flag in this simulator
    // (the game only tracks it via win-counters), so this is an approximation:
    // the tick the mechanical bonus first turns on, not the narrative reveal.
    if (hasWarriorSynergy(s) && !hasWarriorSynergy(prev))
      emit('discovery', { what: 'warrior_sword_synergy_active', str: Math.floor(s.strength), power: Math.floor(calcPower(s)) });
    if (hasScholarSynergy(s) && !hasScholarSynergy(prev))
      emit('discovery', { what: 'scholar_staff_synergy_active', int: Math.floor(s.intelligence), power: Math.floor(calcPower(s)) });

    if (prev.currentActivity === 'dungeon' && prev.combatTimer === 3) {
      const d = DUNGEONS[prev.currentDungeon];
      const floor = prev.currentFloor;
      const power = Math.floor(calcPower(prev));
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

    const fp = progressFingerprint(s);
    if (fp === plateauFingerprint) {
      plateauTicks++;
      if (plateauTicks >= PLATEAU_LIMIT) {
        emit('plateau', { power: Math.floor(calcPower(s)), ticksFlat: plateauTicks });
        break;
      }
    } else {
      plateauFingerprint = fp;
      plateauTicks = 0;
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
  lines.push('  CHRONICLE OF POWER — BALANCE SIMULATION REPORT (v2)');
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
    lines.push(`  Progress:     DF:${s.dungeonProgress[0]}/10  AR:${s.dungeonProgress[1]}/10  SC:${s.dungeonProgress[2]}/12`);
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

// ── WORKSHOP ECONOMY ANALYSIS ────────────────────────────────────────────────
//
// The workshop unlocks post-SC and cannot affect the dungeon walls.
// What we verify here is purely economic: are ingredient costs sane relative
// to post-SC gold income, and do potions provide a meaningful ROI?
//
// Gold income is modelled as a full SC run (12 floors, floor-by-floor rewards).
// We compute both with and without Merchant (×2 gold multiplier).

const WORKSHOP_INGREDIENTS = [
  { id: 'ember_root',         name: 'Ember Root',         cost: 120, rarity: 'Common' },
  { id: 'pale_brine',         name: 'Pale Brine',         cost: 120, rarity: 'Common' },
  { id: 'iron_gall',          name: 'Iron Gall',          cost: 150, rarity: 'Common' },
  { id: 'shadowmoss',         name: 'Shadowmoss',         cost: 200, rarity: 'Rare'   },
  { id: 'crystallized_focus', name: 'Crystallized Focus', cost: 250, rarity: 'Rare'   },
  { id: 'gilt_spore',         name: 'Gilt Spore',         cost: 300, rarity: 'Rare'   },
  { id: 'void_dust',          name: 'Void Dust',          cost: 500, rarity: 'Exotic' },
  { id: 'abyssal_dew',        name: 'Abyssal Dew',        cost: 600, rarity: 'Exotic' },
];

// Key combos: [ name, [ingredientIds], potionEffect, durationTicks ]
const WORKSHOP_KEY_COMBOS = [
  { name: "Warrior's Draft  (common STR)",   ids: ['ember_root', 'iron_gall', 'pale_brine'],                 effect: 'STR ×1.5',  dur: 180 },
  { name: "Scholar's Ink    (common INT)",   ids: ['crystallized_focus', 'pale_brine', 'shadowmoss'],        effect: 'INT ×1.5',  dur: 180 },
  { name: "Titan's Blood    (rare STR)",     ids: ['ember_root', 'ember_root', 'iron_gall'],                 effect: 'STR ×2.5',  dur: 180 },
  { name: "Mindfire         (rare INT)",     ids: ['crystallized_focus', 'crystallized_focus', 'shadowmoss'],effect: 'INT ×2.5',  dur: 180 },
  { name: 'Midas Tincture   (rare GOLD)',    ids: ['gilt_spore', 'gilt_spore', 'pale_brine'],                effect: 'gold ×2.0', dur: 300 },
  { name: 'Clarity Draft    (common FOCUS)', ids: ['crystallized_focus', 'ember_root', 'shadowmoss'],        effect: 'focus cap+20, half decay', dur: 180 },
  { name: 'Void Draught     (exotic FOCUS)', ids: ['abyssal_dew', 'crystallized_focus', 'void_dust'],        effect: 'focus cap×2, zero decay',  dur: 300 },
  { name: 'Pact Seal        (exotic SLOT)',  ids: ['abyssal_dew', 'gilt_spore', 'void_dust'],                effect: '4th companion slot',        dur: 300 },
];

function ingredientCost(id, merchant = false) {
  const ing = WORKSHOP_INGREDIENTS.find(i => i.id === id);
  if (!ing) return 0;
  return merchant ? Math.floor(ing.cost * 0.7) : ing.cost;
}

function comboCost(ids, merchant = false) {
  return ids.reduce((sum, id) => sum + ingredientCost(id, merchant), 0);
}

function scRunGold(merchant = false) {
  // Full SC run: 12 floors, reward formula: floor(80 × (floor+1) × 1.2 × multiplier)
  const mult = merchant ? 2 : 1;
  let total = 0;
  for (let f = 0; f < 12; f++) total += Math.floor(80 * (f + 1) * 1.2 * mult);
  return total;
}

function buildWorkshopReport(results) {
  const lines = [];
  lines.push('');
  lines.push('═'.repeat(78));
  lines.push('  WORKSHOP ECONOMY ANALYSIS');
  lines.push('═'.repeat(78));
  lines.push('  Workshop unlocks post-SC. These checks verify gold flow vs. ingredient costs.');
  lines.push('  "Runs" = full SC clears (12 floors). Merchant halves ingredient costs AND');
  lines.push('  doubles run gold, compounding significantly.');
  lines.push('');

  const goldNoMerch = scRunGold(false);
  const goldMerch   = scRunGold(true);
  lines.push('  POST-SC GOLD PER FULL RUN');
  lines.push('─'.repeat(78));
  lines.push(`  Without Merchant:  ${goldNoMerch}g / run`);
  lines.push(`  With Merchant:     ${goldMerch}g / run  (2× rewards)`);
  lines.push(`  Merchant discount: ingredient costs −30%`);
  lines.push('');

  lines.push('  INGREDIENT AFFORDABILITY  (cost vs. runs-to-buy)');
  lines.push('─'.repeat(78));
  lines.push(`  ${'Ingredient'.padEnd(22)} ${'Cost'.padStart(5)}   ${'w/ Merch'.padStart(8)}   ${'Runs (base)'.padStart(12)}   ${'Runs (merch)'.padStart(12)}`);
  for (const ing of WORKSHOP_INGREDIENTS) {
    const base  = ing.cost;
    const disc  = Math.floor(ing.cost * 0.7);
    const rBase = (base / goldNoMerch).toFixed(2);
    const rMrch = (disc / goldMerch).toFixed(2);
    lines.push(`  ${ing.name.padEnd(22)} ${String(base).padStart(5)}g  ${String(disc).padStart(6)}g    ${rBase.padStart(10)}x    ${rMrch.padStart(10)}x  [${ing.rarity}]`);
  }
  lines.push('');

  lines.push('  KEY BREW COSTS  (3-ingredient combos)');
  lines.push('─'.repeat(78));
  for (const combo of WORKSHOP_KEY_COMBOS) {
    const base  = comboCost(combo.ids);
    const disc  = comboCost(combo.ids, true);
    const rBase = (base / goldNoMerch).toFixed(2);
    const rMrch = (disc / goldMerch).toFixed(2);
    const ingList = combo.ids.map(id => WORKSHOP_INGREDIENTS.find(i => i.id === id)?.name || id).join(' + ');
    lines.push(`  ${combo.name.padEnd(38)}  ${String(base).padStart(5)}g  →  ${String(disc).padStart(5)}g w/merch`);
    lines.push(`    ${ingList}`);
    lines.push(`    Runs: ${rBase}x base  /  ${rMrch}x w/merch    Effect: ${combo.effect}  (${combo.dur}s)`);

    // Flag balance issues
    if (parseFloat(rBase) < 0.15)
      lines.push(`    ⚠  Trivially cheap without Merchant — may need a cost increase`);
    if (parseFloat(rMrch) > 1.5)
      lines.push(`    ⚠  More than 1.5 runs even with Merchant — consider reducing cost`);
    lines.push('');
  }

  // Potion ROI: compare training gains during potion vs. without
  lines.push('  TRAINING POTION ROI  (stat gain during 180-tick potion at typical post-SC state)');
  lines.push('─'.repeat(78));
  lines.push('  Assumes: level 15, STR/INT ~200, cap ~330 (60+150+lv10+sc90), focus=0 baseline.');
  lines.push('  Multiplier baseline: 1 + 15×0.075 = 2.125 (baseMulti at lv15).');
  lines.push('  Cap penalty at 200/330 = 1 − (200/330) ≈ 0.394.');
  {
    const lv = 15, stat = 200, cap = 60 + lv * 10 + 30 + 60 + 90; // base+lv+DF+AR+SC full clears
    const baseMulti = 1 + lv * 0.075;
    const penalty = Math.max(0, 1 - stat / cap);
    const baseGain = 1 * baseMulti * penalty; // 1 = training stat base value
    const gain180Base = baseGain * 180;
    for (const [label, mult] of [['No potion (baseline)', 1], ['×1.5 potion (Common)', 1.5], ['×2.5 potion (Rare)', 2.5]]) {
      const gain = gain180Base * mult;
      const extra = gain - gain180Base;
      const pct   = mult === 1 ? '' : `  (+${extra.toFixed(1)} extra, +${Math.round((mult - 1) * 100)}% more)`;
      lines.push(`  ${label.padEnd(30)}  +${gain.toFixed(1)} stat over 180t${pct}`);
    }
    lines.push(`  Cap: ${cap}  Penalty: ${(penalty * 100).toFixed(1)}%  Base gain/tick: ${baseGain.toFixed(3)}`);
    lines.push('');
    lines.push('  Verdict: at cap penalty ~39%, potions are meaningful but not dominant.');
    lines.push('  Near-cap play (penalty < 10%): potions provide very little — player must');
    lines.push('  meditate + focus-train to expand the cap first. This is intentional design.');
  }
  lines.push('─'.repeat(78));

  // Cross-reference against actual sim final states
  const playerLike = results.find(r => r.label.startsWith('C:'));
  if (playerLike) {
    const fs = playerLike.finalState;
    const actualCap = 60 + fs.level * 10 + 30 + 60 + 90; // assumes full clears
    const actualPenalty = Math.max(0, 1 - (fs.strength / actualCap));
    lines.push('');
    lines.push('  CROSS-CHECK vs. sim run C (Player-Like) final state:');
    lines.push(`  Level: ${fs.level}  STR: ${Math.floor(fs.strength)}  INT: ${Math.floor(fs.intelligence)}`);
    lines.push(`  Effective cap: ${actualCap}  STR cap-penalty: ${(actualPenalty * 100).toFixed(1)}%`);
    if (actualPenalty > 0.25) {
      lines.push(`  ✓ Plenty of headroom — training potions will feel impactful`);
    } else if (actualPenalty > 0.05) {
      lines.push(`  ~ Some headroom — potions useful but diminishing`);
    } else {
      lines.push(`  ⚠  Near cap — potions will barely register without focus expansion first`);
    }
  }

  lines.push('═'.repeat(78));
  return lines.join('\n');
}

// ── RUN & SAVE ────────────────────────────────────────────────────────────────

const results = [
  runSimulation(makeNaiveStrategy(),      { label: 'A: Naive Grind         (no meditation, highest dungeon first)' }),
  runSimulation(makeFocusStrategy(),      { label: 'B: Focus Rhythm        (meditates at lv5, highest dungeon first)' }),
  runSimulation(makePlayerLikeStrategy(), { label: 'C: Player-Like         (progressive dungeons, focus rhythm, magic-first)' }),
  runSimulation(makeAfkStrategy(),        { label: 'D: AFK                 (one training action at t=0, never acts again)' }),
];

const report = buildReport(results) + buildWorkshopReport(results);
console.log(report);

// Firing tick per discovery, keyed by the `what` tag emitted above.
// Undefined if that discovery never fired during the run.
function discoveryTicks(events) {
  const out = {};
  for (const e of events) if (e.type === 'discovery') out[e.what] = e.t;
  return out;
}

// Per-dungeon deepest floor cleared and the floor the run is currently
// walled at (null if the dungeon was fully cleared).
function dungeonWalls(finalState) {
  return DUNGEONS.map((d, i) => {
    const cleared = finalState.dungeonProgress[i];
    return { dungeon: d.name, floorsCleared: cleared, totalFloors: d.floors,
      wallFloor: cleared < d.floors ? cleared + 1 : null };
  });
}

// Tick of each cultivation_advance event, plus ticks-since-previous-rank
// (or since t=0 for rank 1) — the "minutes to next rank" figures for
// cross-checking against Ticket 3 §3.1.
function cultivationTimeline(events) {
  const advances = events.filter(e => e.type === 'cultivation_advance');
  let prevTick = 0;
  return advances.map(e => {
    const minutesToRank = (e.t - prevTick) / 60;
    prevTick = e.t;
    return { rank: e.rank, name: e.name, statCap: e.statCap, tick: e.t, minutesSincePreviousRank: Math.round(minutesToRank * 10) / 10 };
  });
}

const outDir = 'sim-results';
if (!fs.existsSync(outDir)) fs.mkdirSync(outDir);
const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
fs.writeFileSync(path.join(outDir, 'latest.txt'), report);
fs.writeFileSync(path.join(outDir, `run-${ts}.txt`), report);
fs.writeFileSync(path.join(outDir, 'latest.json'), JSON.stringify(results.map(r => ({
  label: r.label,
  summary: {
    ticks: r.finalState.tick, level: r.finalState.level,
    power: Math.floor(calcPower(r.finalState)),
    stats: {
      strength: Math.floor(r.finalState.strength), intelligence: Math.floor(r.finalState.intelligence),
      vitality: Math.floor(r.finalState.vitality), agility: Math.floor(r.finalState.agility),
    },
    gold: Math.floor(r.finalState.gold),
    equipment: { weapon: r.finalState.equippedWeapon, armor: r.finalState.equippedArmor },
    dungeonProgress: r.finalState.dungeonProgress,
    dungeonWalls: dungeonWalls(r.finalState),
    focusDiscovered: r.finalState.focusDiscovered,
    merchantDiscovered: r.finalState.merchantDiscovered,
    discoveryTicks: discoveryTicks(r.events),
    endReason: r.events.at(-1)?.type ?? 'maxTicks',
    cultivation: {
      rank: r.finalState.cultivation.rank,
      rankName: CULTIVATION.RANKS[r.finalState.cultivation.rank].name,
      qi: Math.floor(r.finalState.cultivation.qi),
      totalQiEarned: Math.floor(r.finalState.cultivation.totalQiEarned),
      timeline: cultivationTimeline(r.events),
    },
  },
  ttcMetrics: r.ttcMetrics, events: r.events,
})), null, 2));
console.log(`\nSaved to: sim-results/latest.txt  (and run-${ts}.txt)`);
