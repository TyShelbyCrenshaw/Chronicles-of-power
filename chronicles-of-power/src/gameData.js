export const SAVE_KEY = 'chronicle_of_power_save';
export const TICK_INTERVAL = 1000;
export const SIM_ENABLED = import.meta.env.VITE_SIM_MODE === 'true';
export const SIM_SPEED = 50;

// Absolute ceiling on the four primary character stats. This is a HARD cap:
// no source of any kind may push a stat above it. The existing soft cap
// (getCapPenalty in gameLogic.js) governs the approach; this governs the ceiling.
export const STAT_HARD_CAP = 300;

// The four stats subject to STAT_HARD_CAP. Focus is NOT included — Focus has
// its own ceiling via getFocusCap().
export const CAPPED_STATS = ['strength', 'intelligence', 'vitality', 'agility'];

export const TRAINING_ACTIVITIES = {
  combat: {
    name: 'Combat Training',
    unlockLevel: 1,
    stats: { strength: 1, vitality: 0.5 },
    description: 'Sharpen your blade and harden your body.'
  },
  magic: {
    name: 'Magic Study',
    unlockLevel: 1,
    stats: { intelligence: 1, agility: 0.5 },
    description: 'Attune your mind to the flow of mana.'
  },
  meditation: {
    name: 'Meditation',
    unlockLevel: 5,
    stats: { focus: 2 },
    description: 'Sit in silence. Still the noise within.',
    special: 'training_boost'
  }
};

// ── Companions ───────────────────────────────────────────────────────────────
// Each companion's `bonus` is the source of truth for its mechanical effect.
// gameLogic.js reads these values directly — no hardcoded duplicates.
//
// bonus.type semantics:
//   combat_str  — when this companion is active AND a weapon in synergy.weaponIds
//                 is equipped AND the stat threshold is met, total STR contribution
//                 to power becomes (1 + value)×.  value 0.5 → 1.5× total.
//   combat_int  — same, for INT.
//   focus_cap   — additive bonus to the meditation focus cap (base 30).
//   gold        — additive bonus to gold rewards. value 1.0 → ×2 gold.
//
export const COMPANIONS = {
  warrior: {
    name: 'Warrior',
    // Raised from 0.5 → 0.7 (Ticket 3 §3.2): at the Ascendant cultivation cap
    // (650), 0.5 leaves the Warrior build walling one floor short of a full
    // Sunken Citadel clear (3685 power vs. 3835 needed) while the Scholar
    // build (0.8) clears it. 0.7 closes that gap (3859 power) with a
    // comparable margin. Re-run the balance simulator if this changes again.
    bonus: { type: 'combat_str', value: 0.7 },
    synergy: {
      weaponIds: [
        'sword', 'reinforced_sword', 'iron_warblade',
        'greatsword', 'champion_sword', 'war_axe',
        'runic_blade', 'void_reaper',
      ],
      threshold: { stat: 'strength', value: 100 },
    },
    unlockCondition: { type: 'dungeon', dungeon: 0, floor: 10 },
    description: 'Has fought alongside many bladesmiths. Claims the right sword changes everything.'
  },
  scholar: {
    name: 'Scholar',
    bonus: { type: 'combat_int', value: 0.8 },
    synergy: {
      weaponIds: [
        'staff', 'balanced_staff', 'mystic_staff',
        'arcane_tome', 'abyssal_core',
      ],
      threshold: { stat: 'intelligence', value: 50 },
    },
    unlockCondition: { type: 'dungeon', dungeon: 1, floor: 10 },
    description: 'Believes knowledge and the right conduit can multiply arcane power tenfold.'
  },
  monk: {
    name: 'Monk',
    bonus: { type: 'focus_cap', value: 15 },
    unlockCondition: { type: 'level', level: 15 },
    description: 'Seeks inner tranquility above all else. Claims stillness is its own strength.'
  },
  merchant: {
    name: 'Merchant',
    bonus: { type: 'gold', value: 1.0 },
    unlockCondition: { type: 'dungeon', dungeon: 1, floor: 10 },
    description: 'Knows the value of everything. Has walked every trade road.'
  }
};

// ── Dungeons ─────────────────────────────────────────────────────────────────
// HP curves smoothed to match simulator. The "wall" feel comes from the soft
// cap + battle threshold combo — not from spikes in the HP curve.
//
// New tuning depends on:
//   - Battle threshold 0.65 (was 0.7)
//   - Dungeon cap bonus on clear (DF +30, AR +60, SC +90)
//   - Soft cap that actually caps (was a 1% floor — now exponential decay)
//
export const DUNGEONS = [
  {
    name: 'Dark Forest',
    floors: 10,
    unlockLevel: 1,
    monsterHP: [40, 65, 95, 130, 175, 230, 295, 370, 455, 550],
    rewards: { gold: 12, xp: 15 }
  },
  {
    name: 'Ancient Ruins',
    floors: 10,
    unlockLevel: 5,
    // Smoothed curve — 600 → 2000 over 10 floors. Wall lives in the math, not the spike.
    monsterHP: [600, 700, 800, 950, 1100, 1250, 1400, 1550, 1750, 2000],
    rewards: { gold: 30, xp: 40 }
  },
  {
    name: 'Sunken Citadel',
    floors: 12,
    unlockLevel: 1,
    unlockAfterDungeon: 1,
    // Starts at 2000 (matches AR endgame, no overlap), ends at 5900.
    monsterHP: [2000, 2200, 2450, 2700, 3000, 3350, 3700, 4100, 4500, 4950, 5400, 5900],
    rewards: { gold: 80, xp: 80 }
  }
];

// ── Cultivation ──────────────────────────────────────────────────────────────
// Second progression currency (Ticket 3). Qi buys permanent rank advances that
// raise the primary-stat hard cap. Gold buys temporary power (gear); Qi buys
// permanent power (ceiling).
//
// Naming is settled — do not revisit. "Qi" (singular, uncountable) is the
// resource. "Cultivation ranks" are the ladder. "Body Tempering" is rank 0 —
// achieved, not purchased. "Essence" is reserved for a future ticket's
// elemental variants and must not appear here.
export const CULTIVATION = {
  // Rank 0 is the entry state and cannot be purchased. Ranks 1+ cost Qi.
  // flavor is the line CULTIVATION_ADVANCE prepends to activityLog on
  // reaching that rank; rank 0's is null (it's reached by training, not
  // purchased, and has no breakthrough moment of its own).
  RANKS: [
    { id: 'body_tempering',  name: 'Body Tempering',  statCap: 300, qiCost:    0, flavor: null },
    { id: 'qi_gathering',    name: 'Qi Gathering',    statCap: 350, qiCost:   40, flavor: 'The rhythm steadies. You can hold it now without trying.' },
    { id: 'qi_condensation', name: 'Qi Condensation', statCap: 400, qiCost:   90, flavor: 'What was mist has become water. It has weight.' },
    { id: 'foundation',      name: 'Foundation',      statCap: 450, qiCost:  180, flavor: 'Something settles into place that will not move again.' },
    { id: 'core_formation',  name: 'Core Formation',  statCap: 500, qiCost:  340, flavor: 'A center forms. Everything else now orbits it.' },
    { id: 'nascent_soul',    name: 'Nascent Soul',    statCap: 575, qiCost:  620, flavor: 'You feel yourself become something with an inside.' },
    { id: 'ascendant',       name: 'Ascendant',       statCap: 650, qiCost: 1100, flavor: 'The Citadel no longer seems deep.' },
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

// ── Equipment ────────────────────────────────────────────────────────────────
// Tiers expanded to give the player something to chase between major level
// milestones. Costs scale aggressively at high tiers — Merchant becomes essential
// for funding endgame gear (this is the third wall).
//
export const EQUIPMENT = {
  weapons: [
    { id: 'sword',            name: 'Iron Sword',         cost: 100,    strength: 10,                    unlockLevel: 1,
      description: 'Reliable. Countless warriors have carried one.' },
    { id: 'reinforced_sword', name: 'Reinforced Sword',   cost: 250,    strength: 15,                    unlockLevel: 5,
      description: 'Heavier. Hits harder.' },
    { id: 'staff',            name: 'Enchanted Staff',    cost: 250,                  intelligence: 15,  unlockLevel: 5,
      description: 'Hums faintly in your hand.' },
    { id: 'balanced_staff',   name: 'Balanced Staff',     cost: 250,    strength: 5,  intelligence: 10,  unlockLevel: 5,
      description: 'Neither blade nor rod — something in between.' },
    { id: 'iron_warblade',    name: 'Iron Warblade',      cost: 1200,   strength: 25,                    unlockLevel: 7,
      description: 'A soldier\'s weapon. Pragmatic. Lethal.' },
    { id: 'mystic_staff',     name: 'Mystic Staff',       cost: 1200,                 intelligence: 25,  unlockLevel: 8,
      description: 'Carved from a tree that grew over a leyline.' },
    { id: 'greatsword',       name: 'Greatsword',         cost: 3500,   strength: 40,                    unlockLevel: 10,
      description: 'A weapon for those who need to end things quickly.' },
    { id: 'champion_sword',   name: 'Champion\'s Sword',  cost: 8000,   strength: 65,                    unlockLevel: 12,
      description: 'Forged for those who lead from the front.' },
    { id: 'war_axe',          name: 'War Axe',            cost: 18000,  strength: 90,                    unlockLevel: 13,
      description: 'Brutal. Unsubtle. Gets the job done.' },
    { id: 'runic_blade',      name: 'Runic Blade',        cost: 45000,  strength: 140,                   unlockLevel: 15,
      description: 'Ancient runes pulse along its edge.' },
    { id: 'arcane_tome',      name: 'Arcane Tome',        cost: 45000,                intelligence: 140, unlockLevel: 15,
      description: 'Pages that shimmer. Knowledge compressed beyond reason.' },
    { id: 'void_reaper',      name: 'Void Reaper',        cost: 120000, strength: 220,                   unlockLevel: 18,
      description: 'It hums between heartbeats. The silence is louder than the sound.' },
    { id: 'abyssal_core',     name: 'Abyssal Core',       cost: 120000,               intelligence: 220, unlockLevel: 18,
      description: 'A truth too large for any one mind. Most cannot bear to read it.' },
  ],
  armor: [
    { id: 'leather',         name: 'Leather Armor',      cost: 100,    vitality: 20,  unlockLevel: 1  },
    { id: 'chain',           name: 'Chain Mail',         cost: 300,    vitality: 40,  unlockLevel: 5  },
    { id: 'studded_leather', name: 'Studded Leather',    cost: 1000,   vitality: 70,  unlockLevel: 7,
      description: 'Boiled hide reinforced with iron studs.' },
    { id: 'plate',           name: 'Plate Armor',        cost: 3000,   vitality: 110, unlockLevel: 10 },
    { id: 'guardian_plate',  name: 'Guardian Plate',     cost: 10000,  vitality: 160, unlockLevel: 13,
      description: 'Worn by those who stood between cities and what came for them.' },
    { id: 'dragon_scale',    name: 'Dragon Scale Armor', cost: 35000,  vitality: 250, unlockLevel: 15,
      description: 'Forged from something that should not have been killable.' },
    { id: 'titan_armor',     name: 'Titan Armor',        cost: 90000,  vitality: 400, unlockLevel: 18,
      description: 'Older than the kingdom that lost it.' },
  ]
};

// ── Workshop ──────────────────────────────────────────────────────────────────
// All workshop logic reads constants from here — no hardcoded values in logic.
//
export const WORKSHOP = {
  INGREDIENTS: [
    { id: 'ember_root',         name: 'Ember Root',          cost: 120, rarity: 'Common', elementalType: 'Fire' },
    { id: 'pale_brine',         name: 'Pale Brine',          cost: 120, rarity: 'Common', elementalType: 'Body' },
    { id: 'iron_gall',          name: 'Iron Gall',           cost: 150, rarity: 'Common', elementalType: 'Body' },
    { id: 'shadowmoss',         name: 'Shadowmoss',          cost: 200, rarity: 'Rare',   elementalType: 'Mind' },
    { id: 'crystallized_focus', name: 'Crystallized Focus',  cost: 250, rarity: 'Rare',   elementalType: 'Mind' },
    { id: 'gilt_spore',         name: 'Gilt Spore',          cost: 300, rarity: 'Rare',   elementalType: 'Gold' },
    { id: 'void_dust',          name: 'Void Dust',           cost: 500, rarity: 'Exotic', elementalType: 'Void' },
    { id: 'abyssal_dew',        name: 'Abyssal Dew',         cost: 600, rarity: 'Exotic', elementalType: 'Void' },
  ],

  // sortedKey = ingredient ids sorted alphabetically, joined with |
  RECIPES: [
    { id: 'r_strength_minor',     sortedKey: 'ember_root|iron_gall|pale_brine',                  outputPotionId: 'warrior_draft',     tier: 'Common' },
    { id: 'r_strength_major',     sortedKey: 'ember_root|ember_root|iron_gall',                  outputPotionId: 'titans_blood',      tier: 'Rare'   },
    { id: 'r_intelligence_minor', sortedKey: 'crystallized_focus|pale_brine|shadowmoss',         outputPotionId: 'scholars_ink',      tier: 'Common' },
    { id: 'r_intelligence_major', sortedKey: 'crystallized_focus|crystallized_focus|shadowmoss', outputPotionId: 'mindfire',          tier: 'Rare'   },
    { id: 'r_vitality_minor',     sortedKey: 'iron_gall|pale_brine|pale_brine',                  outputPotionId: 'ironhide_brew',     tier: 'Common' },
    { id: 'r_vitality_major',     sortedKey: 'gilt_spore|iron_gall|iron_gall',                   outputPotionId: 'ironhide_elixir',   tier: 'Rare'   },
    { id: 'r_agility_minor',      sortedKey: 'ember_root|pale_brine|shadowmoss',                 outputPotionId: 'quickstep_tonic',  tier: 'Common' },
    { id: 'r_agility_major',      sortedKey: 'ember_root|gilt_spore|shadowmoss',                 outputPotionId: 'windstep',         tier: 'Rare'   },
    { id: 'r_gold',               sortedKey: 'gilt_spore|gilt_spore|pale_brine',                 outputPotionId: 'midas_tincture',   tier: 'Rare'   },
    { id: 'r_focus_minor',        sortedKey: 'crystallized_focus|ember_root|shadowmoss',         outputPotionId: 'clarity_draft',    tier: 'Common' },
    { id: 'r_void_draught',       sortedKey: 'abyssal_dew|crystallized_focus|void_dust',         outputPotionId: 'void_draught',     tier: 'Exotic' },
    { id: 'r_companion_slot',     sortedKey: 'abyssal_dew|gilt_spore|void_dust',                 outputPotionId: 'pact_seal',        tier: 'Exotic' },
  ],

  POTIONS: [
    { id: 'warrior_draft',   name: "Warrior's Draft",  duration: 180, effectType: 'training_mult', effectStat: 'strength',     effectValue: 1.5 },
    { id: 'titans_blood',    name: "Titan's Blood",     duration: 180, effectType: 'training_mult', effectStat: 'strength',     effectValue: 2.5 },
    { id: 'scholars_ink',    name: "Scholar's Ink",     duration: 180, effectType: 'training_mult', effectStat: 'intelligence', effectValue: 1.5 },
    { id: 'mindfire',        name: 'Mindfire',          duration: 180, effectType: 'training_mult', effectStat: 'intelligence', effectValue: 2.5 },
    { id: 'ironhide_brew',   name: 'Ironhide Brew',     duration: 180, effectType: 'training_mult', effectStat: 'vitality',     effectValue: 1.5 },
    { id: 'ironhide_elixir', name: 'Ironhide Elixir',   duration: 180, effectType: 'training_mult', effectStat: 'vitality',     effectValue: 2.5 },
    { id: 'quickstep_tonic', name: 'Quickstep Tonic',   duration: 180, effectType: 'training_mult', effectStat: 'agility',      effectValue: 1.5 },
    { id: 'windstep',        name: 'Windstep',          duration: 180, effectType: 'training_mult', effectStat: 'agility',      effectValue: 2.5 },
    { id: 'midas_tincture',  name: 'Midas Tincture',    duration: 300, effectType: 'gold_mult',                                 effectValue: 2.0 },
    { id: 'clarity_draft',   name: 'Clarity Draft',     duration: 180, effectType: 'clarity_boost'                                               },
    { id: 'void_draught',    name: 'Void Draught',      duration: 300, effectType: 'void_focus'                                                  },
    { id: 'pact_seal',       name: 'Pact Seal',         duration: 300, effectType: 'companion_slot'                                              },
  ],

  DREGS_STAT_BONUS:              15,
  MARKET_REFRESH_INTERVAL:     3000,
  MARKET_SLOT_COUNT:              6,
  MAX_INGREDIENT_STACK:           3,
  MAX_POTION_INVENTORY:           3,
  MAX_ACTIVE_COMPANIONS_WITH_SEAL: 4,
  BASE_MAX_ACTIVE_COMPANIONS:     3,
};

// ── Companion Quests ──────────────────────────────────────────────────────────
export const COMPANION_QUESTS = {
  warrior: [
    { label: 'Trial of Steel',      desc: 'Win 5 dungeon floors with Warrior active.',                       condition: { type: 'companionFloors',      companion: 'warrior', value: 5  }, reward: { gold: 300 },             flavor: 'The Warrior nods. "You\'re improving. I\'ve seen worse."' },
    { label: 'The Right Tool',       desc: 'Win 20 floors with Warrior active and a sword equipped.',         condition: { type: 'companionWeaponFloors', companion: 'warrior', value: 20 }, reward: { gold: 800, strength: 5 }, flavor: '"Now you understand. Blade and bearer. One thing."' },
    { label: "Citadel's Champion",   desc: 'Clear the Sunken Citadel with Warrior active.',                   condition: { type: 'dungeonClearWithComp', companion: 'warrior', dungeon: 2 }, reward: { gold: 2000, strength: 15 }, flavor: 'She places her hand on your shoulder at the exit. No words needed.' },
  ],
  scholar: [
    { label: 'First Lesson',         desc: 'Win 5 dungeon floors with the Scholar active.',                   condition: { type: 'companionFloors',      companion: 'scholar', value: 5  }, reward: { gold: 300 },                   flavor: '"Adequate," the Scholar says. "We will build on this."' },
    { label: 'Staff and Scroll',      desc: 'Win 20 floors with Scholar active and a staff or tome equipped.', condition: { type: 'companionWeaponFloors', companion: 'scholar', value: 20 }, reward: { gold: 800, intelligence: 5 }, flavor: '"The resonance is undeniable now. You feel it too."' },
    { label: 'Into the Abyss',        desc: 'Clear the Sunken Citadel with Scholar active.',                   condition: { type: 'dungeonClearWithComp', companion: 'scholar', dungeon: 2 }, reward: { gold: 2000, intelligence: 15 }, flavor: 'She copies a formula into her scroll. Labels it with your name.' },
  ],
  monk: [
    { label: 'Breath and Step',       desc: 'Win 5 dungeon floors with the Monk active.',                      condition: { type: 'companionFloors',    companion: 'monk', value: 5  }, reward: { gold: 200 },            flavor: '"The body knows the way," the Monk says. "Trust it."' },
    { label: 'Stillness in Motion',   desc: 'Reach 20 Focus with Monk active.',                                condition: { type: 'statWithComp', companion: 'monk', stat: 'focus', value: 20 }, reward: { gold: 600, vitality: 5 }, flavor: '"There it is. The quiet underneath everything."' },
    { label: 'The Furthest Room',     desc: 'Clear the Sunken Citadel with Monk active.',                      condition: { type: 'dungeonClearWithComp', companion: 'monk', dungeon: 2 }, reward: { gold: 1500, vitality: 10 }, flavor: 'She meditates at the Citadel entrance for an hour after. You wait.' },
  ],
  merchant: [
    { label: 'First Trade',           desc: 'Earn 1,000 gold total with Merchant active.',                     condition: { type: 'companionGoldEarned', companion: 'merchant', value: 1000  }, reward: { gold: 400 },           flavor: '"A deal\'s a deal," the Merchant says, counting coins.' },
    { label: 'The Long Road',         desc: 'Buy 5 pieces of equipment with Merchant active.',                 condition: { type: 'companionEquipBuys',  companion: 'merchant', value: 5     }, reward: { gold: 1200, agility: 5 }, flavor: '"You\'re spending right," she says. "That\'s rarer than gold."' },
    { label: 'Empire of One',         desc: 'Accumulate 50,000 gold (Merchant not required).',                 condition: { type: 'goldReached',                                value: 50000 }, reward: { gold: 5000 },          flavor: '"Now you understand what gold actually is," she says. "Power, deferred."' },
  ],
};