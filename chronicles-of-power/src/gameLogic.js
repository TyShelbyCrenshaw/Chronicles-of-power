import { TRAINING_ACTIVITIES, COMPANIONS, DUNGEONS, EQUIPMENT, WORKSHOP, COMPANION_QUESTS, STAT_HARD_CAP, CAPPED_STATS, CULTIVATION } from './gameData';
import { evaluateDiscoveries, consumePendingEffects, isFeatureUnlocked } from './discoveryEngine';

// ── BALANCE CONSTANTS — KEEP IN SYNC WITH simulate.js ───────────────────────
//
// These values mirror simulate.js exactly. If you change one, change the other,
// and re-run the sim to confirm the new pacing still hits the targets in
// TARGETS.ttc / TARGETS.fails.
//
const BATTLE_THRESHOLD     = 0.65;   // power must be ≥ 65% of monster HP
const FOCUS_REVEAL_INT     = 150;    // INT at which Focus is unmasked
const FOCUS_DECAY          = 1;      // focus lost per training tick
const DUNGEON_CAP_BASE     = 30;     // cap bonus from clearing dungeon 0 (DF)
const DUNGEON_CAP_STEP     = 30;     // each dungeon adds another +30
const TRAIN_MULTI_PER_LV   = 0.075;  // baseMulti = 1 + level × this
const FOCUS_BASE_CAP       = 30;     // meditation focus ceiling
const FOCUS_REWARD_PER_TICK = 2;     // focus gained per meditation tick

// ── INITIAL STATE ───────────────────────────────────────────────────────────
export const initialState = {
  level: 1,
  xp: 0,
  strength: 15,
  intelligence: 15,
  vitality: 15,
  agility: 15,
  focus: 0,
  gold: 100,

  currentActivity: null,
  trainingActivity: null,
  currentDungeon: null,
  currentFloor: 0,
  combatTimer: 0,

  unlockedCompanions: [],
  activeCompanions: [],
  equipment: { weapon: null, armor: null },
  ownedEquipment: { weapons: [], armor: [] },
  dungeonProgress: [0, 0, 0],

  discoveries: [],
  focusDiscovered: false,

  // Synergy discovery flow — kept silent until the player has won enough
  // floors with the right setup.
  scholarStaffWins: 0,
  warriorSwordWins: 0,
  scholarStaffDiscovered: false,
  warriorSwordDiscovered: false,

  // Wall #3 — Merchant gold-resource progression
  merchantDiscovered: false,
  citadelClearsWithoutMerchant: 0,

  totalTrainingActions: 0,
  dungeonFailures: {},
  totalDungeonFailures: 0,
  runLog: [],
  tick: 0,

  selectedTab: 'training',
  activityLog: ['Welcome to Chronicle of Power. Train your body. Explore the dark places of the world.'],

  // ── Workshop ──────────────────────────────────────────────────────────────
  workshopUnlocked: false,
  workshopUnlockTick: null,
  workshopPendingLog: null,
  ingredientInventory: {},
  potionInventory: [],
  marketSlots: [],
  marketLastRefreshTick: null,
  brewSlots: [null, null, null],
  activePotion: null,
  discoveredRecipes: [],
  totalBrews: 0,
  workshopLog: [],
  voidDraughtFirstUsed: false,

  // ── Companion Quests ──────────────────────────────────────────────────────
  companionQuests: {
    warrior:  { claimed: [false, false, false] },
    scholar:  { claimed: [false, false, false] },
    monk:     { claimed: [false, false, false] },
    merchant: { claimed: [false, false, false] },
  },
  companionFloorWins:     { warrior: 0, scholar: 0, monk: 0, merchant: 0 },
  companionWeaponWins:    { warrior: 0, scholar: 0 },
  companionGoldEarned:    { merchant: 0 },
  companionEquipBuys:     { merchant: 0 },
  companionDungeonClears: {},  // { [companionId]: [dungeonIndex, ...] }

  // ── Hidden Discovery & Breakthrough Framework ────────────────────────────
  discoveryEngine: {
    discoveries: {},
    featureFlags: {},
    pendingEffects: [],
  },

  // ── Cultivation (Ticket 3) ────────────────────────────────────────────────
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
};

export function gameReducer(state, action) {
  switch (action.type) {
    case 'TICK':             return processTick(state);
    case 'START_TRAINING': {
      const switchLog = action.activity !== state.trainingActivity ? [
        ...(state.runLog || []),
        { e: 'train', t: state.tick || 0, to: action.activity, from: state.trainingActivity,
          str: Math.floor(state.strength), int: Math.floor(state.intelligence),
          vit: Math.floor(state.vitality), foc: Math.floor(state.focus) }
      ] : (state.runLog || []);
      return { ...state, currentActivity: 'training', trainingActivity: action.activity, runLog: switchLog };
    }
    case 'STOP_ACTIVITY':    return { ...state, currentActivity: null, trainingActivity: null, currentDungeon: null };
    case 'START_DUNGEON':    return { ...state, currentActivity: 'dungeon', currentDungeon: action.dungeon, currentFloor: 0, combatTimer: 0 };
    case 'TOGGLE_COMPANION': return toggleCompanion(state, action.companion);
    case 'BUY_EQUIPMENT':    return buyEquipment(state, action.equipmentType, action.equipment);
    case 'CHANGE_TAB':       return { ...state, selectedTab: action.tab };
    case 'LOAD_SAVE': {
      let loaded = { ...state, ...action.saveData };
      // Expire any potion that timed out while offline
      if (loaded.activePotion && loaded.tick >= loaded.activePotion.expiresAtTick) {
        loaded = expirePotion(loaded);
      }
      // Clamp stats to the player's current cultivation-rank cap — handles
      // both saves from before STAT_HARD_CAP existed and any tampering.
      const loadedCap = getStatCap(loaded);
      let anyClamped = false;
      for (const stat of CAPPED_STATS) {
        const clamped = clampStat(loaded[stat], loadedCap);
        if (clamped !== loaded[stat]) { anyClamped = true; loaded = { ...loaded, [stat]: clamped }; }
      }
      if (anyClamped) {
        loaded = { ...loaded, activityLog: [`⚖️ Your body has found its true limit. Stats now peak at ${loadedCap}.`, ...loaded.activityLog] };
      }
      return loaded;
    }
    case 'RESET_GAME':
      localStorage.removeItem('chronicle_of_power_save');
      return { ...initialState };

    // ── Discovery presentation (Ticket 2) ──────────────────────────────────
    case 'CONSUME_DISCOVERY_EFFECTS': {
      const [nextState] = consumePendingEffects(state);
      return nextState;
    }

    // ── Cultivation (Ticket 3) ──────────────────────────────────────────────
    // Advances exactly one rank. No target argument — the next rank is
    // always rank + 1; ranks are strictly sequential, no skipping, no
    // rank-down. Silent no-op if already at max rank or Qi is insufficient.
    case 'CULTIVATION_ADVANCE': {
      const cult = state.cultivation ?? { rank: 0, qi: 0, totalQiEarned: 0, qiFirstClears: [], cultivationUnlocked: false };
      const nextRankIndex = cult.rank + 1;
      if (nextRankIndex >= CULTIVATION.RANKS.length) return state;
      const nextRank = CULTIVATION.RANKS[nextRankIndex];
      if (cult.qi < nextRank.qiCost) return state;
      return {
        ...state,
        cultivation: { ...cult, rank: nextRankIndex, qi: cult.qi - nextRank.qiCost },
        activityLog: [
          `⛰️ Breakthrough: ${nextRank.name}. Your limits expand to ${nextRank.statCap}.`,
          nextRank.flavor,
          ...state.activityLog,
        ],
        runLog: [...(state.runLog || []), { e: 'cultivation_advance', t: state.tick, rank: nextRankIndex, qiSpent: nextRank.qiCost }],
      };
    }

    // ── Workshop actions ───────────────────────────────────────────────────
    case 'WORKSHOP_INIT_MARKET': {
      if ((state.marketSlots || []).length > 0) return state;
      const slots = generateMarketSlots(state.tick);
      return { ...state, marketSlots: slots, marketLastRefreshTick: state.tick };
    }
    case 'WORKSHOP_BUY_INGREDIENT': {
      const ingr = WORKSHOP.INGREDIENTS.find(i => i.id === action.ingredientId);
      if (!ingr) return state;
      const owned = (state.ingredientInventory || {})[action.ingredientId] || 0;
      if (owned >= WORKSHOP.MAX_INGREDIENT_STACK) return state;
      const discount = state.activeCompanions.includes('merchant') ? 0.7 : 1;
      const cost = Math.floor(ingr.cost * discount);
      if (state.gold < cost) return state;
      return {
        ...state,
        gold: state.gold - cost,
        ingredientInventory: { ...(state.ingredientInventory || {}), [action.ingredientId]: owned + 1 },
      };
    }
    case 'WORKSHOP_ADD_TO_BREW': {
      const inv = state.ingredientInventory || {};
      if ((inv[action.ingredientId] || 0) <= 0) return state;
      const nextEmpty = state.brewSlots.findIndex(s => s === null);
      if (nextEmpty === -1) return state;
      const newSlots = [...state.brewSlots];
      newSlots[nextEmpty] = action.ingredientId;
      return {
        ...state,
        brewSlots: newSlots,
        ingredientInventory: { ...inv, [action.ingredientId]: inv[action.ingredientId] - 1 },
      };
    }
    case 'WORKSHOP_REMOVE_FROM_BREW': {
      const slotId = state.brewSlots[action.slotIndex];
      if (!slotId) return state;
      const newSlots = [...state.brewSlots];
      newSlots[action.slotIndex] = null;
      const inv = state.ingredientInventory || {};
      return {
        ...state,
        brewSlots: newSlots,
        ingredientInventory: { ...inv, [slotId]: (inv[slotId] || 0) + 1 },
      };
    }
    case 'WORKSHOP_BREW':
      return processBrew(state);
    case 'WORKSHOP_USE_POTION': {
      if (state.activePotion) return state;
      const potInv = state.potionInventory || [];
      const potIdx = potInv.indexOf(action.potionId);
      if (potIdx === -1) return state;
      const potion = WORKSHOP.POTIONS.find(p => p.id === action.potionId);
      if (!potion) return state;
      const logs = [`🧪 ${potion.name} active. ${potion.duration} seconds remaining.`];
      let voidFirst = state.voidDraughtFirstUsed;
      if (action.potionId === 'void_draught' && !voidFirst) {
        voidFirst = true;
        logs.push(`The Monk watches you drink. 'You've found what I sought my whole life,' she says quietly.`);
      }
      return {
        ...state,
        potionInventory: potInv.filter((_, i) => i !== potIdx),
        activePotion: { potionId: action.potionId, expiresAtTick: state.tick + potion.duration },
        voidDraughtFirstUsed: voidFirst,
        activityLog: [...logs, ...state.activityLog],
      };
    }

    // ── Companion quest claim ──────────────────────────────────────────────
    case 'COMPANION_QUEST_CLAIM': {
      const { companionId, stageIndex } = action;
      const questDef  = COMPANION_QUESTS[companionId]?.[stageIndex];
      const questData = state.companionQuests?.[companionId];
      if (!questDef || !questData || questData.claimed[stageIndex]) return state;
      if (!evalQuestCond(state, questDef.condition)) return state;
      const newClaimed = [...questData.claimed];
      newClaimed[stageIndex] = true;
      let ns = {
        ...state,
        companionQuests: {
          ...state.companionQuests,
          [companionId]: { ...questData, claimed: newClaimed },
        },
        activityLog: [questDef.flavor, `📜 Quest complete: ${questDef.label}`, ...state.activityLog],
      };
      const questCap = getStatCap(state);
      if (questDef.reward.gold)         ns.gold         = ns.gold         + questDef.reward.gold;
      if (questDef.reward.strength)     ns.strength     = clampStat(ns.strength     + questDef.reward.strength, questCap);
      if (questDef.reward.intelligence) ns.intelligence = clampStat(ns.intelligence + questDef.reward.intelligence, questCap);
      if (questDef.reward.vitality)     ns.vitality     = clampStat(ns.vitality     + questDef.reward.vitality, questCap);
      if (questDef.reward.agility)      ns.agility      = clampStat(ns.agility      + questDef.reward.agility, questCap);
      return ns;
    }

    default: return state;
  }
}

export function getXPForLevel(level) {
  return Math.floor(100 * Math.pow(1.5, level - 1));
}

// ── BALANCE HELPERS ─────────────────────────────────────────────────────────

/**
 * The player's current primary-stat ceiling, derived from cultivation rank.
 * Falls back to STAT_HARD_CAP for any state predating Ticket 3.
 */
export function getStatCap(state) {
  const rankIndex = state.cultivation?.rank ?? 0;
  return CULTIVATION.RANKS[rankIndex]?.statCap ?? STAT_HARD_CAP;
}

/**
 * Clamp a primary stat value to [0, cap]. Pure. Must be applied at EVERY site
 * that writes strength / intelligence / vitality / agility onto state,
 * regardless of the source of the increase. The default parameter preserves
 * the pre-Ticket-3 one-argument behaviour, so any call site missed in a
 * future sweep degrades to the rank-0 cap rather than throwing or going
 * uncapped — the safe failure direction.
 */
export function clampStat(value, cap = STAT_HARD_CAP) {
  if (!Number.isFinite(value)) return 0;
  return Math.min(cap, Math.max(0, value));
}

// HARD CAP. Stats cannot grow beyond effectiveCap. Period.
//
// Why a hard zero and not a soft decay: this is an idle game. Any nonzero
// growth above cap is, given enough wall-clock time, unbounded. Soft caps
// turn into "leave it running for an hour" exploits.
//
// The whole point of the Focus mechanic is that it's the ONLY way past your
// natural ceiling — players who don't engage with the meditate→train cycle
// cannot exceed (baseCap + dungeonBonus). Players who DO engage can push up
// to (baseCap + dungeonBonus + focusBonus). When focus decays to 0 the
// effective cap drops back, and stats freeze in place until focus is rebuilt
// or level/dungeon-progress raises the floor.
//
// Below cap: linear approach (full growth at 0, near-zero growth at cap).
// At/above cap: HARD ZERO. Do not change this without checking the AFK
// scenario in simulate.js — soften it and the wall silently re-breaks.
function getCapPenalty(stat, effectiveCap) {
  if (effectiveCap <= 0) return 0;
  if (stat >= effectiveCap) return 0;
  return 1 - (stat / effectiveCap);
}

// Each cleared dungeon raises the player's effective stat cap. Partial clears
// give partial credit. This is what feeds dungeon progress back into training.
function getDungeonCapBonus(state) {
  return (state.dungeonProgress || []).reduce((sum, floorsCleared, i) => {
    const d = DUNGEONS[i]; if (!d) return sum;
    const full = DUNGEON_CAP_BASE + i * DUNGEON_CAP_STEP;
    const frac = Math.min(1, floorsCleared / d.floors);
    return sum + Math.floor(full * frac);
  }, 0);
}

// Companion synergy lookup driven by data. Returns true iff the named companion
// is active, an eligible weapon is equipped, and the gating stat threshold is met.
function checkSynergy(state, companionId) {
  const comp = COMPANIONS[companionId];
  if (!comp || !comp.synergy) return false;
  if (!state.activeCompanions.includes(companionId)) return false;
  if (!comp.synergy.weaponIds.includes(state.equipment.weapon)) return false;
  const { stat, value } = comp.synergy.threshold;
  return state[stat] > value;
}

// Focus cap reads Monk bonus and active potion. Void Draught doubles the
// combined cap; Clarity Draft adds a flat +20.
function getFocusCap(state) {
  const monkActive = state.activeCompanions.includes('monk');
  const monkBonus  = monkActive ? (COMPANIONS.monk.bonus.value || 0) : 0;
  let cap = FOCUS_BASE_CAP + monkBonus;
  const pid = state.activePotion?.potionId;
  if (pid === 'void_draught')   cap *= 2;
  else if (pid === 'clarity_draft') cap += 20;
  return cap;
}

// Gold multiplier: Merchant companion and Midas Tincture stack multiplicatively.
function getGoldMultiplier(state) {
  let mult = 1;
  if (state.activeCompanions.includes('merchant')) mult *= 1 + (COMPANIONS.merchant.bonus.value || 0);
  if (state.activePotion?.potionId === 'midas_tincture') mult *= 2.0;
  return mult;
}

// Centralised power calc — used by both combat and (potentially) UI display.
// Returns { power, scholarStaffActive, warriorSwordActive }.
export function calcPlayerPower(state) {
  const equippedWeapon = state.equipment.weapon
    ? EQUIPMENT.weapons.find(w => w.id === state.equipment.weapon)
    : null;
  const equippedArmor = state.equipment.armor
    ? EQUIPMENT.armor.find(a => a.id === state.equipment.armor)
    : null;

  const wSTR = equippedWeapon?.strength     || 0;
  const wINT = equippedWeapon?.intelligence || 0;
  const aVIT = equippedArmor?.vitality      || 0;

  let power = state.strength + state.intelligence + state.vitality + state.agility
            + wSTR + wINT + aVIT;

  const warriorSwordActive = checkSynergy(state, 'warrior');
  const scholarStaffActive = checkSynergy(state, 'scholar');

  if (warriorSwordActive) {
    const bonus = COMPANIONS.warrior.bonus.value || 0;
    power += (state.strength + wSTR) * bonus;
  }
  if (scholarStaffActive) {
    const bonus = COMPANIONS.scholar.bonus.value || 0;
    power += (state.intelligence + wINT) * bonus;
  }

  return { power, scholarStaffActive, warriorSwordActive };
}

// ── TICK ────────────────────────────────────────────────────────────────────
function processTick(state) {
  let newState = { ...state, tick: (state.tick || 0) + 1 };
  if (state.currentActivity === 'training' && state.trainingActivity) {
    newState = processTraining(newState);
  } else if (state.currentActivity === 'dungeon' && state.currentDungeon !== null) {
    newState = processDungeon(newState);
  }

  // Flush deferred log messages (e.g. workshop unlock second beat)
  if (newState.workshopPendingLog && newState.tick >= newState.workshopPendingLog.tick) {
    newState = {
      ...newState,
      activityLog: [...newState.workshopPendingLog.messages, ...newState.activityLog],
      workshopPendingLog: null,
    };
  }

  // Potion expiry
  if (newState.activePotion && newState.tick >= newState.activePotion.expiresAtTick) {
    newState = expirePotion(newState);
  }

  // Market auto-refresh
  if (newState.workshopUnlocked && newState.marketLastRefreshTick !== null &&
      newState.tick - newState.marketLastRefreshTick >= WORKSHOP.MARKET_REFRESH_INTERVAL) {
    newState = {
      ...newState,
      marketSlots: generateMarketSlots(newState.tick),
      marketLastRefreshTick: newState.tick,
    };
  }

  // Defensive backstop: guarantee the current cultivation-rank cap holds
  // regardless of source.
  const tickCap = getStatCap(newState);
  for (const stat of CAPPED_STATS) {
    const clamped = clampStat(newState[stat], tickCap);
    if (clamped !== newState[stat]) newState = { ...newState, [stat]: clamped };
  }

  // Workshop unlock — alternate path: reaching the stat hard cap on all four
  // primary stats. A full Sunken Citadel clear (the original trigger, above
  // in processDungeon) is no longer reachable once stats hard-cap at 300 —
  // see docs/balance-baseline-300cap.md. Both triggers stay active; whichever
  // comes first unlocks the workshop.
  if (!newState.workshopUnlocked && CAPPED_STATS.every(stat => newState[stat] >= STAT_HARD_CAP)) {
    newState.workshopUnlocked = true;
    newState.workshopUnlockTick = newState.tick;
    newState.runLog = [...(newState.runLog || []), { e: 'unlock', t: newState.tick, what: 'workshop' }];
    newState.activityLog = [
      `Your body will not grow stronger by this road again. Something in you has gone still — and something else has gone quiet, listening.`,
      ...newState.activityLog
    ];
    newState.workshopPendingLog = {
      tick: newState.tick + 2,
      messages: [`A satchel waits at your door that wasn't there this morning. Inside: a clay flask, a small brazier, and ingredients you don't recognize. A note reads: 'Combine. See what happens.'`],
    };
  }

  newState = evaluateDiscoveries(newState);

  // Cultivation tab gate — mirrors the workshopUnlocked pattern, but sourced
  // from the engine's featureFlags (via the public isFeatureUnlocked API,
  // never by reaching into discoveryEngine internals) rather than a
  // hand-set flag, since 'cultivation' is unlocked by the qi_awakening
  // discovery's UnlockFeature action, not by dungeon-clear code here.
  if (!newState.cultivation.cultivationUnlocked && isFeatureUnlocked(newState, 'cultivation')) {
    newState = { ...newState, cultivation: { ...newState.cultivation, cultivationUnlocked: true } };
  }

  return newState;
}

// ── COMPANION QUEST CONDITION EVALUATOR (also exported for component use) ────
export function evalQuestCond(state, cond) {
  switch (cond.type) {
    case 'companionFloors':       return (state.companionFloorWins?.[cond.companion] || 0)  >= cond.value;
    case 'companionWeaponFloors': return (state.companionWeaponWins?.[cond.companion] || 0) >= cond.value;
    case 'dungeonClearWithComp':  return (state.companionDungeonClears?.[cond.companion] || []).includes(cond.dungeon);
    case 'statWithComp':          return state.activeCompanions.includes(cond.companion) && Math.floor(state[cond.stat]) >= cond.value;
    case 'companionGoldEarned':   return (state.companionGoldEarned?.[cond.companion] || 0) >= cond.value;
    case 'companionEquipBuys':    return (state.companionEquipBuys?.[cond.companion] || 0)  >= cond.value;
    case 'goldReached':           return state.gold >= cond.value;
    default: return false;
  }
}

// ── TRAINING ────────────────────────────────────────────────────────────────
function processTraining(state) {
  const activity = TRAINING_ACTIVITIES[state.trainingActivity];
  if (!activity) return state;

  let newState = { ...state, totalTrainingActions: state.totalTrainingActions + 1 };
  const baseMultiplier = 1 + (state.level * TRAIN_MULTI_PER_LV);

  // ── MEDITATION ──────────────────────────────────────────────────────────
  if (state.trainingActivity === 'meditation') {
    const focusCap = getFocusCap(state);
    Object.entries(activity.stats).forEach(([stat, baseValue]) => {
      if (stat === 'focus') {
        newState[stat] = Math.min(focusCap, state[stat] + (baseValue * baseMultiplier));
      } else {
        newState[stat] = state[stat] + (baseValue * baseMultiplier);
      }
    });
    return newState;
  }

  // ── ACTIVE TRAINING (combat / magic) ────────────────────────────────────
  let totalMultiplier = baseMultiplier;

  let focusBonus = 1;
  if (state.focus > 0) {
    if (state.focus >= 21)      focusBonus = 1.5;
    else if (state.focus >= 11) focusBonus = 1.4;
    else                        focusBonus = 1.3;
    totalMultiplier *= focusBonus;
  }

  const baseCap      = 60 + (state.level * 10);
  const focusCapBonus = state.focus > 0 ? state.focus * 2.5 : 0;
  const dungBonus    = getDungeonCapBonus(state);
  const effectiveCap = baseCap + focusCapBonus + dungBonus;

  // Active training-potion multiplier (applied per-stat, additive on top of focus bonus)
  const activePot = state.activePotion
    ? WORKSHOP.POTIONS.find(p => p.id === state.activePotion.potionId)
    : null;

  let softCapHit = false;
  const hardCap = getStatCap(state);
  Object.entries(activity.stats).forEach(([stat, baseValue]) => {
    const penalty = getCapPenalty(state[stat], effectiveCap);
    // Warn once when the stat is essentially stalled with no Focus to lean on.
    if (penalty <= 0.05 && state.focus === 0 && state.level >= 5) softCapHit = true;
    const potionMult = (activePot?.effectType === 'training_mult' && activePot.effectStat === stat)
      ? activePot.effectValue
      : 1;
    const grown = state[stat] + baseValue * totalMultiplier * penalty * potionMult;
    newState[stat] = CAPPED_STATS.includes(stat) ? clampStat(grown, hardCap) : grown;
  });

  // Soft cap first-time warning
  if (softCapHit && !(state.discoveries || []).includes('softcap_warned')) {
    newState.discoveries = [...(newState.discoveries || []), 'softcap_warned'];
    newState.activityLog = [
      `⚠️ Progress crawls to a halt. Your body has reached its limit... for now.`,
      ...newState.activityLog.slice(0, 49)
    ];
  }

  // ── FOCUS REVEAL — at INT 100 ─────────────────────────────────────────
  if (!state.focusDiscovered && newState.intelligence >= FOCUS_REVEAL_INT) {
    newState.focusDiscovered = true;
    newState.discoveries = [...(newState.discoveries || []), 'focus_revealed'];
    newState.runLog = [...(newState.runLog || []), {
      e: 'discovery', t: newState.tick, what: 'focus_revealed',
      lv: newState.level, str: Math.floor(newState.strength), int: Math.floor(newState.intelligence)
    }];
    newState.activityLog = [
      `✨ Your intelligence reaches a new height — and with it, a startling realization.`,
      `You've been wielding FOCUS this entire time. A hidden force, amplifying your training all along.`,
      `Focus is now visible in your character panel. Meditate to build it. Train to spend it.`,
      ...newState.activityLog.slice(0, 47)
    ];
  } else if (!state.focusDiscovered && focusBonus > 1 && state.totalTrainingActions % 20 === 0) {
    // Subtle breadcrumb every 20 ticks before the reveal
    newState.activityLog = [
      `Your mind feels strangely attuned. Training flows more easily than it should.`,
      ...newState.activityLog.slice(0, 49)
    ];
  }

  // Focus decay — halved by Clarity Draft, suspended by Void Draught
  if (state.focus > 0) {
    const pid = state.activePotion?.potionId;
    const decay = pid === 'void_draught' ? 0
                : pid === 'clarity_draft' ? FOCUS_DECAY / 2
                : FOCUS_DECAY;
    newState.focus = Math.max(0, state.focus - decay);
    if (newState.focus === 0 && state.focusDiscovered) {
      newState.activityLog = [
        `🔴 Your mental clarity fades. Training slows.`,
        ...newState.activityLog.slice(0, 49)
      ];
    }
  }

  return newState;
}

// ── DUNGEON ─────────────────────────────────────────────────────────────────
function processDungeon(state) {
  const dungeon = DUNGEONS[state.currentDungeon];
  if (!dungeon) return state;

  let newState = { ...state };

  if (state.combatTimer < 3) {
    newState.combatTimer = state.combatTimer + 1;
    return newState;
  }
  newState.combatTimer = 0;

  const floor = state.currentFloor;
  const { power: playerPower, scholarStaffActive, warriorSwordActive } = calcPlayerPower(state);

  // Track if either synergy is firing while still undiscovered — we hide
  // power numbers from the log during that window so the player doesn't
  // figure it out from the math.
  const anySynergyUndiscovered =
    (scholarStaffActive && !state.scholarStaffDiscovered) ||
    (warriorSwordActive && !state.warriorSwordDiscovered);

  // Monster HP
  let monsterHP;
  if (dungeon.monsterHP) {
    monsterHP = dungeon.monsterHP[floor] ?? dungeon.monsterHP[dungeon.monsterHP.length - 1];
  } else {
    monsterHP = dungeon.baseMonsterHP * Math.pow(floor + 1, 1.3);
  }

  const battleSuccess = playerPower >= monsterHP * BATTLE_THRESHOLD;
  const goldMultiplier = getGoldMultiplier(state);
  const hasMerchant    = state.activeCompanions.includes('merchant');

  if (battleSuccess) {
    const goldReward = Math.floor(dungeon.rewards.gold * (floor + 1) * 1.2 * goldMultiplier);
    const xpReward   = Math.floor(dungeon.rewards.xp   * (floor + 1));

    newState.gold = state.gold + goldReward;
    newState.xp   = state.xp   + xpReward;
    newState.currentFloor = floor + 1;

    if (floor + 1 > (state.dungeonProgress[state.currentDungeon] || 0)) {
      newState.dungeonProgress = [...state.dungeonProgress];
      newState.dungeonProgress[state.currentDungeon] = floor + 1;
    }

    // Qi (Ticket 3) — earned only on a successful clear, only in the Sunken
    // Citadel, only floor 4+. No multipliers (Merchant/Midas affect gold
    // only), no partial-on-defeat. Awarded silently — no per-floor log line,
    // the Cultivation tab shows the balance.
    if (state.currentDungeon === CULTIVATION.QI_DUNGEON) {
      const floor1 = floor + 1;
      const qiBase = Math.max(0, floor1 - CULTIVATION.QI_FLOOR_FLOOR);
      if (qiBase > 0) {
        const isFirstQiClear = !(state.cultivation?.qiFirstClears ?? []).includes(floor1);
        const qiGain = qiBase + (isFirstQiClear ? CULTIVATION.QI_FIRST_CLEAR_BONUS : 0);
        const prevCult = state.cultivation ?? { rank: 0, qi: 0, totalQiEarned: 0, qiFirstClears: [], cultivationUnlocked: false };
        newState.cultivation = {
          ...prevCult,
          qi: prevCult.qi + qiGain,
          totalQiEarned: prevCult.totalQiEarned + qiGain,
          qiFirstClears: isFirstQiClear ? [...prevCult.qiFirstClears, floor1] : prevCult.qiFirstClears,
        };
        newState.runLog = [...(newState.runLog || []), {
          e: 'qi_gain', t: newState.tick, fl: floor1, amt: qiGain, first: isFirstQiClear,
        }];
      }
    }

    // Companion quest counters
    const newFW = { ...(newState.companionFloorWins || {}) };
    for (const cId of state.activeCompanions) {
      if (cId in newFW) newFW[cId] = (newFW[cId] || 0) + 1;
    }
    newState.companionFloorWins = newFW;

    // Weapon-specific wins (for quest stage 2)
    const wId = state.equipment.weapon;
    if (wId) {
      if (state.activeCompanions.includes('warrior') && COMPANIONS.warrior.synergy.weaponIds.includes(wId)) {
        newState.companionWeaponWins = {
          ...(newState.companionWeaponWins || {}),
          warrior: ((newState.companionWeaponWins || {}).warrior || 0) + 1,
        };
      }
      if (state.activeCompanions.includes('scholar') && COMPANIONS.scholar.synergy.weaponIds.includes(wId)) {
        newState.companionWeaponWins = {
          ...(newState.companionWeaponWins || {}),
          scholar: ((newState.companionWeaponWins || {}).scholar || 0) + 1,
        };
      }
    }

    // Merchant gold earned counter
    if (state.activeCompanions.includes('merchant')) {
      newState.companionGoldEarned = {
        ...(newState.companionGoldEarned || {}),
        merchant: ((newState.companionGoldEarned || {}).merchant || 0) + goldReward,
      };
    }

    newState.runLog = [...(newState.runLog || []), {
      e: 'floor_pass', t: newState.tick, d: dungeon.name,
      fl: floor + 1, pow: Math.floor(playerPower), hp: Math.floor(monsterHP)
    }];

    // ── SYNERGY WIN TRACKING ─────────────────────────────────────────────
    if (scholarStaffActive && !state.scholarStaffDiscovered) {
      const wins = (state.scholarStaffWins || 0) + 1;
      newState.scholarStaffWins = wins;
      if (wins === 2) {
        newState.activityLog = [
          `⚔️ Floor ${floor + 1} cleared! +${goldReward} gold, +${xpReward} XP`,
          `Something felt different in that fight. The Scholar watched your staff with unusual interest.`,
          ...state.activityLog
        ];
      } else if (wins >= 4) {
        newState.scholarStaffDiscovered = true;
        newState.discoveries = [...(newState.discoveries || []), 'scholar_staff_synergy'];
        newState.runLog = [...(newState.runLog || []), {
          e: 'discovery', t: newState.tick, what: 'scholar_staff_synergy',
          lv: newState.level, pow: Math.floor(playerPower)
        }];
        newState.activityLog = [
          `⚡ SYNERGY DISCOVERED! The Scholar's knowledge flows through the staff — arcane power amplified!`,
          `⚔️ Floor ${floor + 1} cleared! +${goldReward} gold, +${xpReward} XP  [Power: ${Math.floor(playerPower)} | Monster: ${Math.floor(monsterHP)}]`,
          ...state.activityLog
        ];
      } else {
        newState.activityLog = [
          `⚔️ Floor ${floor + 1} cleared! +${goldReward} gold, +${xpReward} XP`,
          ...state.activityLog
        ];
      }
    } else if (warriorSwordActive && !state.warriorSwordDiscovered) {
      const wins = (state.warriorSwordWins || 0) + 1;
      newState.warriorSwordWins = wins;
      if (wins === 2) {
        newState.activityLog = [
          `⚔️ Floor ${floor + 1} cleared! +${goldReward} gold, +${xpReward} XP`,
          `The Warrior gave your blade a long look. Said nothing. Nodded.`,
          ...state.activityLog
        ];
      } else if (wins >= 4) {
        newState.warriorSwordDiscovered = true;
        newState.discoveries = [...(newState.discoveries || []), 'warrior_sword_synergy'];
        newState.runLog = [...(newState.runLog || []), {
          e: 'discovery', t: newState.tick, what: 'warrior_sword_synergy',
          lv: newState.level, pow: Math.floor(playerPower)
        }];
        newState.activityLog = [
          `⚔️ SYNERGY DISCOVERED! The Warrior's battle-sense sharpens your blade — physical power amplified!`,
          `⚔️ Floor ${floor + 1} cleared! +${goldReward} gold, +${xpReward} XP  [Power: ${Math.floor(playerPower)} | Monster: ${Math.floor(monsterHP)}]`,
          ...state.activityLog
        ];
      } else {
        newState.activityLog = [
          `⚔️ Floor ${floor + 1} cleared! +${goldReward} gold, +${xpReward} XP`,
          ...state.activityLog
        ];
      }
    } else if (floor + 1 >= dungeon.floors) {
      // ── DUNGEON COMPLETED ──────────────────────────────────────────────
      newState.runLog = [...(newState.runLog || []), {
        e: 'dungeon_clear', t: newState.tick, d: dungeon.name, lv: newState.level,
        str: Math.floor(state.strength), int: Math.floor(state.intelligence),
        vit: Math.floor(state.vitality), agi: Math.floor(state.agility)
      }];
      newState.activityLog = [
        `🏆 ${dungeon.name} CONQUERED! All floors cleared! +${goldReward} gold, +${xpReward} XP`,
        ...state.activityLog
      ];
      newState.currentActivity = null;
      newState.currentDungeon  = null;
      newState.currentFloor    = 0;

      // Companion quest: track dungeon clears per companion
      const cc = { ...(newState.companionDungeonClears || {}) };
      for (const cId of state.activeCompanions) {
        if (!cc[cId]) cc[cId] = [];
        if (!cc[cId].includes(state.currentDungeon)) cc[cId] = [...cc[cId], state.currentDungeon];
      }
      newState.companionDungeonClears = cc;

      // Merchant discovery on first dungeon clear with Merchant active
      if (hasMerchant && !state.merchantDiscovered) {
        newState.merchantDiscovered = true;
        newState.discoveries = [...(newState.discoveries || []), 'merchant_discovered'];
        newState.runLog = [...(newState.runLog || []), {
          e: 'discovery', t: newState.tick, what: 'merchant_discovered', lv: newState.level
        }];
        newState.activityLog = [
          `💰 DISCOVERY! With the Merchant's eye, your wealth grows far faster. Swap companions for the task at hand.`,
          ...newState.activityLog
        ];
      }

      // Wall #3: Sunken Citadel clears without Merchant trigger gold-economy hints
      if (state.currentDungeon === 2 && !hasMerchant) {
        const clears = (state.citadelClearsWithoutMerchant || 0) + 1;
        newState.citadelClearsWithoutMerchant = clears;
        if (clears === 4)  newState.activityLog = [`💭 Battle fills your veins but not your coffers.`, ...newState.activityLog];
        if (clears === 7)  newState.activityLog = [`💭 Perhaps not every companion needs to swing a sword.`, ...newState.activityLog];
        if (clears === 10) newState.activityLog = [`💭 Gold opens doors that strength alone cannot.`, ...newState.activityLog];
      }

      // Workshop unlock — first full clear of Sunken Citadel (dungeon 2)
      if (state.currentDungeon === 2 && !state.workshopUnlocked) {
        newState.workshopUnlocked = true;
        newState.workshopUnlockTick = newState.tick;
        newState.runLog = [...(newState.runLog || []), { e: 'unlock', t: newState.tick, what: 'workshop' }];
        newState.activityLog = [
          `A hooded figure watched you emerge from the Citadel. She left a satchel at the gate. It smells of ash and something sweet.`,
          ...newState.activityLog
        ];
        newState.workshopPendingLog = {
          tick: newState.tick + 2,
          messages: [`Inside the satchel: a clay flask, a small brazier, and ingredients you don't recognize. A note reads: 'Combine. See what happens.'`],
        };
      }

      newState = checkCompanionUnlocks(newState);
    } else {
      // Normal floor clear
      if (anySynergyUndiscovered) {
        // Hide power numbers until synergy is discovered — preserves the puzzle
        newState.activityLog = [
          `⚔️ Floor ${floor + 1} cleared! +${goldReward} gold, +${xpReward} XP`,
          ...state.activityLog
        ];
      } else {
        newState.activityLog = [
          `⚔️ Floor ${floor + 1} cleared! +${goldReward} gold, +${xpReward} XP  [Power: ${Math.floor(playerPower)} | Monster: ${Math.floor(monsterHP)}]`,
          ...state.activityLog
        ];
      }
    }

  } else {
    // ── DEFEAT ──────────────────────────────────────────────────────────

    const partialGold = Math.floor(dungeon.rewards.gold * floor * 0.3 * goldMultiplier);
    const partialXP   = Math.floor(dungeon.rewards.xp   * floor * 0.3);
    if (partialGold > 0) { newState.gold = state.gold + partialGold; newState.xp = state.xp + partialXP; }

    newState.runLog = [...(newState.runLog || []), {
      e: 'floor_fail', t: newState.tick, d: dungeon.name, fl: floor + 1,
      pow: Math.floor(playerPower), hp: Math.floor(monsterHP),
      gap: Math.floor(monsterHP * BATTLE_THRESHOLD - playerPower),
      str: Math.floor(state.strength), int: Math.floor(state.intelligence),
      vit: Math.floor(state.vitality), agi: Math.floor(state.agility),
      foc: Math.floor(state.focus), focDisc: state.focusDiscovered,
      eq: `${state.equipment.weapon ?? 'none'}/${state.equipment.armor ?? 'none'}`,
      comp: state.activeCompanions.join(',') || 'none'
    }];

    const failureKey = `${state.currentDungeon}-${floor + 1}`;
    newState.dungeonFailures = { ...state.dungeonFailures };
    newState.dungeonFailures[failureKey] = (state.dungeonFailures[failureKey] || 0) + 1;
    newState.totalDungeonFailures = state.totalDungeonFailures + 1;
    const failureCount = newState.dungeonFailures[failureKey];

    const messages = [
      `💀 Defeated on Floor ${floor + 1}.  [Power: ${Math.floor(playerPower)} | Monster: ${Math.floor(monsterHP)}]`,
    ];
    if (partialGold > 0) messages.push(`Partial reward: +${partialGold} gold, +${partialXP} XP`);

    // WALL #1 hints — Ancient Ruins (Focus / training-method discovery)
    if (state.currentDungeon === 1 && floor >= 4) {
      if      (failureCount === 2) messages.push(`💭 Raw strength alone will not carry you here.`);
      else if (failureCount === 3) messages.push(`💭 There is more power in you than your body knows.`);
      else if (failureCount === 4) messages.push(`💭 The mind governs the body. Have you trained yours?`);
      else if (failureCount === 5) messages.push(`💭 Stillness is not weakness. Every veteran knows this.`);
      else if (failureCount >= 7)  messages.push(`💭 Try all training methods. Some doors open from unexpected angles.`);
    }

    // WALL #2 hints — Sunken Citadel (Companion + weapon synergy)
    if (state.currentDungeon === 2 && floor >= 5) {
      if      (failureCount === 2) messages.push(`💭 Your companions watch you fall. Perhaps they could do more.`);
      else if (failureCount === 3) messages.push(`💭 A warrior is only as good as their tools. And their allies.`);
      else if (failureCount === 4) messages.push(`💭 Some bonds form between people and their weapons. Have you found yours?`);
      else if (failureCount === 5) messages.push(`💭 Every companion has a reason for the weapons they favor.`);
      else if (failureCount >= 7)  messages.push(`💭 Try every combination of companion and weapon. Something will click.`);
    }

    // WALL #3 hints — Sunken Citadel deep floors (Merchant gold economy)
    if (state.currentDungeon === 2 && floor >= 9) {
      if      (failureCount === 2) messages.push(`💭 You need better equipment. Better equipment costs gold.`);
      else if (failureCount === 4) messages.push(`💭 Battle fills your veins but not your coffers.`);
      else if (failureCount === 6) messages.push(`💭 Perhaps not every companion needs to swing a sword.`);
    }

    newState.activityLog = [...messages, ...state.activityLog];
    newState.currentActivity = null;
    newState.currentDungeon  = null;
    newState.currentFloor    = 0;
  }

  newState = checkLevelUp(newState);
  return newState;
}

// ── WORKSHOP HELPERS ────────────────────────────────────────────────────────

function seededRandom(seed) {
  let s = (seed ^ 0xdeadbeef) | 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) | 0;
    return (s >>> 0) / 0xFFFFFFFF;
  };
}

function generateMarketSlots(refreshTick) {
  const { INGREDIENTS, MARKET_REFRESH_INTERVAL, MARKET_SLOT_COUNT } = WORKSHOP;
  const seed = Math.floor(refreshTick / MARKET_REFRESH_INTERVAL) + 1;
  const rng  = seededRandom(seed);

  const commons = INGREDIENTS.filter(i => i.rarity === 'Common');
  const rares   = INGREDIENTS.filter(i => i.rarity === 'Rare');
  const exotics = INGREDIENTS.filter(i => i.rarity === 'Exotic');

  const used     = new Set();
  const selected = [];

  const pickFrom = (pool) => {
    const avail = pool.filter(i => !used.has(i.id));
    if (!avail.length) return null;
    const item = avail[Math.floor(rng() * avail.length)];
    used.add(item.id);
    return item.id;
  };
  const pickAny = () => pickFrom(INGREDIENTS);

  // Guaranteed minimums
  selected.push(pickFrom(commons));
  selected.push(pickFrom(commons));
  selected.push(pickFrom(rares));
  selected.push(pickFrom(exotics));

  // Remaining slots — weighted random rarity
  while (selected.filter(Boolean).length < MARKET_SLOT_COUNT) {
    const roll = rng();
    const pick = roll < 0.45 ? pickFrom(commons)
               : roll < 0.80 ? pickFrom(rares)
               : pickFrom(exotics);
    selected.push(pick ?? pickAny());
  }

  return selected.filter(Boolean);
}

function expirePotion(state) {
  if (!state.activePotion) return state;
  const potion = WORKSHOP.POTIONS.find(p => p.id === state.activePotion.potionId);
  const name   = potion?.name || state.activePotion.potionId;
  const logs   = [`🔴 ${name} has worn off.`];

  let companions = state.activeCompanions;
  if (state.activePotion.potionId === 'pact_seal' &&
      companions.length > WORKSHOP.BASE_MAX_ACTIVE_COMPANIONS) {
    companions = companions.slice(0, WORKSHOP.BASE_MAX_ACTIVE_COMPANIONS);
    logs.push(`The Pact Seal fades. Your fourth ally steps back into shadow.`);
  }

  return {
    ...state,
    activePotion: null,
    activeCompanions: companions,
    activityLog: [...logs, ...state.activityLog],
  };
}

function processBrew(state) {
  if (state.brewSlots.some(s => s === null)) return state;

  const key    = [...state.brewSlots].sort().join('|');
  const recipe = WORKSHOP.RECIPES.find(r => r.sortedKey === key);
  const logs   = [];

  let newState = {
    ...state,
    brewSlots: [null, null, null],
    totalBrews: state.totalBrews + 1,
  };

  if (state.totalBrews === 0) {
    logs.push(`Your first brew. The brazier smelled of old copper. You're not sure what you expected.`);
  }

  if (recipe) {
    const potInv = state.potionInventory || [];
    if (potInv.length >= WORKSHOP.MAX_POTION_INVENTORY) {
      newState.activityLog = [
        `Your satchel is full. The potion spills onto the ground.`,
        ...newState.activityLog,
      ];
    } else {
      const potion  = WORKSHOP.POTIONS.find(p => p.id === recipe.outputPotionId);
      const isNew   = !(state.discoveredRecipes || []).includes(recipe.id);
      if (isNew) {
        newState.discoveredRecipes = [...(state.discoveredRecipes || []), recipe.id];
        logs.push(`Something worked. You can feel it.`);
        logs.push(`✨ ${potion?.name || recipe.outputPotionId} — a new brew recorded in your scroll.`);
      }
      newState.potionInventory = [...potInv, recipe.outputPotionId];
    }
    newState.workshopLog = [
      { brewIngredients: state.brewSlots, result: recipe.outputPotionId, tick: state.tick },
      ...(state.workshopLog || []).slice(0, 19),
    ];
  } else {
    const STATS     = ['strength', 'intelligence', 'vitality', 'agility'];
    const statBoosted = STATS[Math.floor(Math.random() * STATS.length)];
    newState[statBoosted] = clampStat(state[statBoosted] + WORKSHOP.DREGS_STAT_BONUS, getStatCap(state));
    const dregsMsg = [
      `The mixture ran cold and grey. A faint warmth in your chest — something carried through.`,
      `Nothing remarkable. Though your muscles feel slightly less tired than before.`,
      `An unremarkable result. You note the combination anyway.`,
    ][state.totalBrews % 3];
    logs.push(dregsMsg);
    newState.workshopLog = [
      { brewIngredients: state.brewSlots, result: 'dregs', statBoosted, tick: state.tick },
      ...(state.workshopLog || []).slice(0, 19),
    ];
  }

  newState.runLog = [...(state.runLog || []), {
    e: 'brew', t: state.tick, key, result: recipe?.outputPotionId || 'dregs',
  }];
  // logs are newest-first; push them on top of activityLog
  if (logs.length) {
    newState.activityLog = [...[...logs].reverse(), ...newState.activityLog];
  }
  return newState;
}

// ── LEVEL UP ────────────────────────────────────────────────────────────────
function checkLevelUp(state) {
  const xpNeeded = getXPForLevel(state.level);
  if (state.xp >= xpNeeded) {
    const newState = {
      ...state,
      level: state.level + 1,
      xp: state.xp - xpNeeded,
      runLog: [...(state.runLog || []), {
        e: 'level_up', t: state.tick, lv: state.level + 1,
        str: Math.floor(state.strength), int: Math.floor(state.intelligence),
        vit: Math.floor(state.vitality), agi: Math.floor(state.agility),
        g: Math.floor(state.gold)
      }],
      activityLog: [`🌟 LEVEL UP! You are now level ${state.level + 1}.`, ...state.activityLog]
    };
    return checkLevelUp(newState);
  }
  return state;
}

// ── COMPANION UNLOCK ────────────────────────────────────────────────────────
function checkCompanionUnlocks(state) {
  const newState = { ...state };
  Object.entries(COMPANIONS).forEach(([id, companion]) => {
    if ((newState.unlockedCompanions || []).includes(id)) return;
    const { type, dungeon, floor, level } = companion.unlockCondition;
    const unlocked =
      (type === 'dungeon' && (newState.dungeonProgress[dungeon] || 0) >= floor) ||
      (type === 'level'   && newState.level >= level);
    if (unlocked) {
      newState.unlockedCompanions = [...(newState.unlockedCompanions || []), id];
      newState.activityLog = [`🤝 ${companion.name} has joined your party.`, ...newState.activityLog];
    }
  });
  return newState;
}

// ── COMPANION TOGGLE ────────────────────────────────────────────────────────
function toggleCompanion(state, companionId) {
  const isActive = state.activeCompanions.includes(companionId);
  if (isActive) return { ...state, activeCompanions: state.activeCompanions.filter(c => c !== companionId) };
  const maxSlots = state.activePotion?.potionId === 'pact_seal'
    ? WORKSHOP.MAX_ACTIVE_COMPANIONS_WITH_SEAL
    : WORKSHOP.BASE_MAX_ACTIVE_COMPANIONS;
  if (state.activeCompanions.length >= maxSlots) return state;
  return { ...state, activeCompanions: [...state.activeCompanions, companionId] };
}

// ── EQUIPMENT BUY/EQUIP ─────────────────────────────────────────────────────
function buyEquipment(state, equipmentType, equipment) {
  const ownedKey    = equipmentType === 'weapon' ? 'weapons' : 'armor';
  const alreadyOwned = state.ownedEquipment[ownedKey].includes(equipment.id);
  if (alreadyOwned) {
    return {
      ...state,
      equipment: { ...state.equipment, [equipmentType]: equipment.id },
      activityLog: [`✅ Equipped ${equipment.name}.`, ...state.activityLog]
    };
  }
  if (state.gold < equipment.cost) return state;
  // Companion quest: equipment bought with Merchant active
  const newEquipBuys = state.activeCompanions.includes('merchant')
    ? { ...(state.companionEquipBuys || {}), merchant: ((state.companionEquipBuys || {}).merchant || 0) + 1 }
    : state.companionEquipBuys;
  return {
    ...state,
    gold: state.gold - equipment.cost,
    equipment: { ...state.equipment, [equipmentType]: equipment.id },
    ownedEquipment: {
      ...state.ownedEquipment,
      [ownedKey]: [...state.ownedEquipment[ownedKey], equipment.id]
    },
    companionEquipBuys: newEquipBuys,
    runLog: [...(state.runLog || []), {
      e: 'buy', t: state.tick || 0, item: equipment.id,
      cost: equipment.cost, gold: Math.floor(state.gold - equipment.cost), lv: state.level
    }],
    activityLog: [`🛡️ Purchased ${equipment.name} for ${equipment.cost} gold.`, ...state.activityLog]
  };
}

// ── EXPORT: Format tick count as h:mm:ss ────────────────────────────────────
export function ticksToTime(ticks) {
  const totalSeconds = Math.floor(ticks / 10);
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
    : `${m}:${String(s).padStart(2, '0')}`;
}

// ── EXPORT: Run-log dump for sharing back to Claude ─────────────────────────
export function buildRunLogExport(state) {
  const summary = {
    tick: state.tick || 0,
    level: state.level,
    stats: { str: Math.floor(state.strength), int: Math.floor(state.intelligence), vit: Math.floor(state.vitality), agi: Math.floor(state.agility) },
    focus: Math.floor(state.focus),
    focusDiscovered: state.focusDiscovered,
    gold: Math.floor(state.gold),
    eq: `${state.equipment.weapon ?? 'none'} / ${state.equipment.armor ?? 'none'}`,
    companions: state.activeCompanions,
    dungeonProgress: state.dungeonProgress,
    discoveries: state.discoveries,
    totalFailures: state.totalDungeonFailures,
  };
  return JSON.stringify({ summary, events: state.runLog || [] }, null, 2);
}