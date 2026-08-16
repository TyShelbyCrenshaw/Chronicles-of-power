import React from 'react';
import { TRAINING_ACTIVITIES, COMPANIONS, DUNGEONS, EQUIPMENT, WORKSHOP, COMPANION_QUESTS, CULTIVATION } from './gameData';
import { evalQuestCond, getStatCap } from './gameLogic';

export function StatBar({ label, value, color, cap = 300 }) {
  const colors = {
    red: 'bg-red-500', blue: 'bg-blue-500', green: 'bg-green-500',
    yellow: 'bg-yellow-500', purple: 'bg-purple-500'
  };
  return (
    <div>
      <div className="flex justify-between text-sm mb-1">
        <span className="text-gray-300">{label}</span>
        <span className="font-semibold">{value}</span>
      </div>
      <div className="w-full bg-slate-700 rounded-full h-2">
        <div
          className={`${colors[color]} h-2 rounded-full transition-all duration-300`}
          style={{ width: `${Math.min((value / cap) * 100, 100)}%` }}
        />
      </div>
    </div>
  );
}

export function ActiveBonusesPanel({ state }) {
  const bonuses = [];

  if (state.equipment.weapon) {
    const weapon = EQUIPMENT.weapons.find(w => w.id === state.equipment.weapon);
    if (weapon) {
      if (weapon.strength)     bonuses.push(`⚔️ ${weapon.name}: +${weapon.strength} STR`);
      if (weapon.intelligence) bonuses.push(`⚔️ ${weapon.name}: +${weapon.intelligence} INT`);
    }
  }
  if (state.equipment.armor) {
    const armor = EQUIPMENT.armor.find(a => a.id === state.equipment.armor);
    if (armor) bonuses.push(`🛡️ ${armor.name}: +${armor.vitality} VIT`);
  }

  state.activeCompanions.forEach(compId => {
    const comp = COMPANIONS[compId];
    if (comp) bonuses.push(`🤝 ${comp.name}: active`);
  });

  if (state.focusDiscovered && state.focus > 0 &&
      state.currentActivity === 'training' && state.trainingActivity !== 'meditation') {
    const pct = state.focus >= 21 ? 50 : state.focus >= 11 ? 40 : 30;
    bonuses.push(`🧘 Focus: +${pct}% training efficiency`);
  }

  // Only display synergy after discovery — not before
  if (state.scholarStaffDiscovered) bonuses.push(`⚡ Scholar + Staff: arcane resonance active`);
  if (state.warriorSwordDiscovered) bonuses.push(`⚔️ Warrior + Sword: battle-bond active`);
  if (state.merchantDiscovered && state.activeCompanions.includes('merchant')) {
    bonuses.push(`💰 Merchant: gold rewards doubled`);
  }

  if (bonuses.length === 0) return null;

  return (
    <div className="mt-4 p-3 bg-green-900/20 rounded-lg border border-green-600/30">
      <div className="text-sm font-semibold text-green-300 mb-2">Active Bonuses</div>
      <div className="space-y-1">
        {bonuses.map((bonus, i) => (
          <div key={i} className="text-xs text-green-100">{bonus}</div>
        ))}
      </div>
    </div>
  );
}

export function TrainingTab({ state, dispatch }) {
  return (
    <div className="space-y-3">
      <h3 className="text-lg font-semibold text-purple-300">Training</h3>

      {Object.entries(TRAINING_ACTIVITIES)
        .filter(([id]) => !(id === 'meditation' && state.level < 5))
        .map(([id, activity]) => {
          const unlocked = state.level >= activity.unlockLevel;
          const isActive = state.currentActivity === 'training' && state.trainingActivity === id;

          let softCapWarning = false;
          if (unlocked && isActive && id !== 'meditation' && state.level >= 5) {
            const baseCap = 60 + (state.level * 10);
            softCapWarning = Object.keys(activity.stats).some(
              stat => state[stat] >= baseCap && state.focus === 0
            );
          }

          return (
            <div key={id} className={`p-3 rounded-lg border ${
              !unlocked ? 'bg-slate-700/30 border-slate-600' :
              isActive  ? 'bg-purple-900/50 border-purple-500' :
                          'bg-slate-700/50 border-slate-600 hover:border-purple-500'
            }`}>
              <div className="flex justify-between items-start mb-2">
                <div>
                  <div className="font-semibold">{activity.name}</div>
                  <div className="text-xs text-gray-400">{activity.description}</div>
                </div>
                {unlocked && !isActive && (
                  <button
                    onClick={() => dispatch({ type: 'START_TRAINING', activity: id })}
                    disabled={state.currentActivity !== null}
                    className="px-3 py-1 bg-purple-600 hover:bg-purple-700 rounded text-sm disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    Start
                  </button>
                )}
                {isActive && <span className="px-3 py-1 bg-green-600 rounded text-sm">Active</span>}
              </div>

              {unlocked && (
                <div className="text-xs text-gray-300 flex gap-2 flex-wrap">
                  {Object.entries(activity.stats).map(([stat, value]) => {
                    if (stat === 'focus' && !state.focusDiscovered) {
                      return (
                        <span key={stat} className="bg-slate-800 px-2 py-1 rounded text-purple-300 italic">
                          ??? effect
                        </span>
                      );
                    }
                    return (
                      <span key={stat} className="bg-slate-800 px-2 py-1 rounded">
                        +{value} {stat}
                      </span>
                    );
                  })}
                </div>
              )}

              {softCapWarning && (
                <div className="text-xs text-red-400 mt-2 font-bold border-t border-red-600/30 pt-2">
                  ⚠️ Progress has stalled. Your body has reached its limit.
                </div>
              )}

              {!unlocked && (
                <div className="text-xs text-gray-500">Unlocks at level {activity.unlockLevel}</div>
              )}
            </div>
          );
        })}

    </div>
  );
}

export function DungeonsTab({ state, dispatch }) {
  return (
    <div className="space-y-3">
      <h3 className="text-lg font-semibold text-pink-300">Dungeons</h3>
      {DUNGEONS.map((dungeon, index) => {
        const unlocked = state.level >= dungeon.unlockLevel &&
          (dungeon.unlockAfterDungeon === undefined ||
            (state.dungeonProgress[dungeon.unlockAfterDungeon] || 0) >= DUNGEONS[dungeon.unlockAfterDungeon].floors);
        const progress = state.dungeonProgress[index] || 0;
        const isActive = state.currentActivity === 'dungeon' && state.currentDungeon === index;

        return (
          <div key={index} className={`p-3 rounded-lg border ${
            !unlocked ? 'bg-slate-700/30 border-slate-600' :
            isActive  ? 'bg-pink-900/50 border-pink-500' :
                        'bg-slate-700/50 border-slate-600 hover:border-pink-500'
          }`}>
            <div className="flex justify-between items-start mb-2">
              <div>
                <div className="font-semibold">{dungeon.name}</div>
                <div className="text-xs text-gray-400">
                  {dungeon.floors} floors · {dungeon.rewards.gold} gold/floor
                </div>
              </div>
              {unlocked && !isActive && (
                <button
                  onClick={() => dispatch({ type: 'START_DUNGEON', dungeon: index })}
                  disabled={state.currentActivity !== null}
                  className="px-3 py-1 bg-pink-600 hover:bg-pink-700 rounded text-sm disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  Enter
                </button>
              )}
              {isActive && <span className="px-3 py-1 bg-green-600 rounded text-sm">Fighting</span>}
            </div>
            {unlocked && (
              <div className="text-xs text-gray-300">
                Progress: {progress} / {dungeon.floors} floors cleared
                <div className="w-full bg-slate-700 rounded-full h-2 mt-1">
                  <div className="bg-pink-500 h-2 rounded-full" style={{ width: `${(progress / dungeon.floors) * 100}%` }} />
                </div>
              </div>
            )}
            {!unlocked && (
              <div className="text-xs text-gray-500">
                {dungeon.unlockAfterDungeon !== undefined
                  ? `Clear ${DUNGEONS[dungeon.unlockAfterDungeon].name} to unlock`
                  : `Unlocks at level ${dungeon.unlockLevel}`}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function CompanionsTab({ state, dispatch }) {
  const maxSlots = state.activePotion?.potionId === 'pact_seal' ? 4 : 3;
  return (
    <div className="space-y-3">
      <h3 className="text-lg font-semibold text-blue-300">Companions ({state.activeCompanions.length}/{maxSlots} active)</h3>
      {Object.entries(COMPANIONS).map(([id, companion]) => {
        const unlocked  = (state.unlockedCompanions || []).includes(id);
        const isActive  = state.activeCompanions.includes(id);
        const quests    = COMPANION_QUESTS[id] || [];
        const questData = state.companionQuests?.[id] || { claimed: [false, false, false] };

        // Determine which quest stages are visible: all unlocked ones sequentially
        // Stage i is visible once stage i-1 is claimed (or i === 0)
        const stageVisible = (i) => i === 0 || questData.claimed[i - 1];
        const hasClaimable = unlocked && quests.some((q, i) => stageVisible(i) && !questData.claimed[i] && evalQuestCond(state, q.condition));

        return (
          <div key={id} className={`p-3 rounded-lg border ${
            !unlocked ? 'bg-slate-700/30 border-slate-600' :
            isActive  ? 'bg-blue-900/50 border-blue-500' :
                        'bg-slate-700/50 border-slate-600 hover:border-blue-500'
          }`}>
            <div className="flex justify-between items-start mb-2">
              <div>
                <div className="flex items-center gap-2">
                  <div className="font-semibold">{companion.name}</div>
                  {hasClaimable && (
                    <span className="w-2 h-2 rounded-full bg-amber-400 inline-block" title="Quest reward ready" />
                  )}
                </div>
                <div className="text-xs text-gray-400">{companion.description}</div>
              </div>
              {unlocked && (
                <button
                  onClick={() => dispatch({ type: 'TOGGLE_COMPANION', companion: id })}
                  disabled={!isActive && state.activeCompanions.length >= maxSlots}
                  className={`px-3 py-1 rounded text-sm transition-colors ${
                    isActive
                      ? 'bg-red-600 hover:bg-red-700'
                      : 'bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed'
                  }`}
                >
                  {isActive ? 'Dismiss' : 'Activate'}
                </button>
              )}
            </div>

            {/* Companion quests — only shown once companion is unlocked */}
            {unlocked && quests.length > 0 && (
              <div className="mt-2 border-t border-blue-700/30 pt-2 space-y-1.5">
                <div className="text-xs uppercase tracking-widest text-blue-400/60">Quests</div>
                {quests.map((quest, i) => {
                  if (!stageVisible(i)) return null;
                  const claimed   = questData.claimed[i];
                  const completed = evalQuestCond(state, quest.condition);
                  const rewardText = Object.entries(quest.reward).map(([k, v]) => `+${v} ${k}`).join(', ');

                  return (
                    <div key={i} className={`p-2 rounded text-xs ${
                      claimed   ? 'bg-green-900/20 border border-green-700/30' :
                      completed ? 'bg-amber-900/20 border border-amber-500/40' :
                                  'bg-slate-800/40 border border-slate-600/30'
                    }`}>
                      <div className="flex justify-between items-start gap-2">
                        <div className="flex-1 min-w-0">
                          <div className={`font-semibold truncate ${claimed ? 'text-green-300' : completed ? 'text-amber-200' : 'text-gray-300'}`}>
                            {claimed ? '✓ ' : completed ? '◆ ' : '○ '}{quest.label}
                          </div>
                          {!claimed && (
                            <div className="text-gray-500 mt-0.5">{quest.desc}</div>
                          )}
                          {claimed && (
                            <div className="text-gray-500 italic mt-0.5 text-xs">{quest.flavor}</div>
                          )}
                          {!claimed && (
                            <div className="text-amber-300/60 mt-0.5">Reward: {rewardText}</div>
                          )}
                        </div>
                        {completed && !claimed && (
                          <button
                            onClick={() => dispatch({ type: 'COMPANION_QUEST_CLAIM', companionId: id, stageIndex: i })}
                            className="flex-shrink-0 px-2 py-0.5 bg-amber-600 hover:bg-amber-500 rounded text-xs font-semibold"
                          >
                            Claim
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {!unlocked && (
              <div className="text-xs text-gray-500">
                {companion.unlockCondition.type === 'dungeon'
                  ? `Complete ${DUNGEONS[companion.unlockCondition.dungeon]?.name || 'a dungeon'}`
                  : `Reach level ${companion.unlockCondition.level}`}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function EquipmentTab({ state, dispatch }) {
  return (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold text-yellow-300">Equipment</h3>

      <div>
        <h4 className="text-md font-semibold mb-2 text-yellow-200">Weapons</h4>
        <div className="space-y-2">
          {EQUIPMENT.weapons.map(weapon => {
            const unlocked  = state.level >= weapon.unlockLevel;
            const equipped  = state.equipment.weapon === weapon.id;
            const owned     = state.ownedEquipment.weapons.includes(weapon.id);
            const canAfford = state.gold >= weapon.cost;

            return (
              <div key={weapon.id} className={`p-2 rounded-lg border text-sm ${
                !unlocked ? 'bg-slate-700/30 border-slate-600' :
                equipped  ? 'bg-yellow-900/50 border-yellow-500' :
                owned     ? 'bg-slate-700/50 border-green-600' :
                            'bg-slate-700/50 border-slate-600'
              }`}>
                <div className="flex justify-between items-center">
                  <div className="flex-1 mr-2">
                    <div className="font-semibold">{weapon.name}</div>
                    <div className="text-xs text-gray-400">
                      {[weapon.strength && `+${weapon.strength} STR`, weapon.intelligence && `+${weapon.intelligence} INT`].filter(Boolean).join(' · ')}
                    </div>
                    {weapon.description && (
                      <div className="text-xs text-gray-500 italic mt-1">{weapon.description}</div>
                    )}
                  </div>
                  <div className="flex-shrink-0">
                    {unlocked && !equipped && !owned && (
                      <button
                        onClick={() => dispatch({ type: 'BUY_EQUIPMENT', equipmentType: 'weapon', equipment: weapon })}
                        disabled={!canAfford}
                        className="px-2 py-1 bg-yellow-600 hover:bg-yellow-700 rounded text-xs disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                      >
                        {weapon.cost} 💰
                      </button>
                    )}
                    {unlocked && !equipped && owned && (
                      <button
                        onClick={() => dispatch({ type: 'BUY_EQUIPMENT', equipmentType: 'weapon', equipment: weapon })}
                        className="px-2 py-1 bg-green-600 hover:bg-green-700 rounded text-xs transition-colors"
                      >
                        Equip
                      </button>
                    )}
                    {equipped  && <span className="text-xs text-yellow-300 font-semibold">⚔️ Equipped</span>}
                    {!unlocked && <span className="text-xs text-gray-500">Lvl {weapon.unlockLevel}</span>}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div>
        <h4 className="text-md font-semibold mb-2 text-yellow-200">Armor</h4>
        <div className="space-y-2">
          {EQUIPMENT.armor.map(armor => {
            const unlocked  = state.level >= armor.unlockLevel;
            const equipped  = state.equipment.armor === armor.id;
            const owned     = state.ownedEquipment.armor.includes(armor.id);
            const canAfford = state.gold >= armor.cost;

            return (
              <div key={armor.id} className={`p-2 rounded-lg border text-sm ${
                !unlocked ? 'bg-slate-700/30 border-slate-600' :
                equipped  ? 'bg-yellow-900/50 border-yellow-500' :
                owned     ? 'bg-slate-700/50 border-green-600' :
                            'bg-slate-700/50 border-slate-600'
              }`}>
                <div className="flex justify-between items-center">
                  <div className="flex-1 mr-2">
                    <div className="font-semibold">{armor.name}</div>
                    <div className="text-xs text-gray-400">+{armor.vitality} VIT</div>
                    {armor.description && (
                      <div className="text-xs text-gray-500 italic mt-1">{armor.description}</div>
                    )}
                  </div>
                  <div className="flex-shrink-0">
                    {unlocked && !equipped && !owned && (
                      <button
                        onClick={() => dispatch({ type: 'BUY_EQUIPMENT', equipmentType: 'armor', equipment: armor })}
                        disabled={!canAfford}
                        className="px-2 py-1 bg-yellow-600 hover:bg-yellow-700 rounded text-xs disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                      >
                        {armor.cost} 💰
                      </button>
                    )}
                    {unlocked && !equipped && owned && (
                      <button
                        onClick={() => dispatch({ type: 'BUY_EQUIPMENT', equipmentType: 'armor', equipment: armor })}
                        className="px-2 py-1 bg-green-600 hover:bg-green-700 rounded text-xs transition-colors"
                      >
                        Equip
                      </button>
                    )}
                    {equipped  && <span className="text-xs text-yellow-300 font-semibold">🛡️ Equipped</span>}
                    {!unlocked && <span className="text-xs text-gray-500">Lvl {armor.unlockLevel}</span>}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ── Workshop helpers ─────────────────────────────────────────────────────────

function getPotionEffectText(potion) {
  if (!potion) return '';
  if (potion.effectType === 'training_mult')
    return `${potion.effectStat} training gains ×${potion.effectValue} (${potion.duration}s)`;
  if (potion.effectType === 'gold_mult')
    return `Gold rewards ×${potion.effectValue} (${potion.duration}s)`;
  if (potion.effectType === 'clarity_boost')
    return `Focus cap +20, decay halved (${potion.duration}s)`;
  if (potion.effectType === 'void_focus')
    return `Focus cap doubled, decay suspended (${potion.duration}s)`;
  if (potion.effectType === 'companion_slot')
    return `Fourth companion slot available (${potion.duration}s)`;
  return `Duration: ${potion.duration}s`;
}

const RARITY_COLOR = { Common: '#94a3b8', Rare: '#60a5fa', Exotic: '#c084fc' };

// ── WorkshopTab ──────────────────────────────────────────────────────────────
export function WorkshopTab({ state, dispatch }) {
  const [scrollOpen, setScrollOpen] = React.useState(false);

  React.useEffect(() => {
    if (state.workshopUnlocked && (state.marketSlots || []).length === 0) {
      dispatch({ type: 'WORKSHOP_INIT_MARKET' });
    }
  }, [state.workshopUnlocked]); // eslint-disable-line react-hooks/exhaustive-deps

  const { INGREDIENTS, RECIPES, POTIONS, MARKET_REFRESH_INTERVAL,
          MAX_INGREDIENT_STACK, MAX_POTION_INVENTORY } = WORKSHOP;

  const ingredientById  = Object.fromEntries(INGREDIENTS.map(i => [i.id, i]));
  const potionById      = Object.fromEntries(POTIONS.map(p => [p.id, p]));

  const hasMerchant     = state.activeCompanions.includes('merchant');
  const getPrice        = (cost) => hasMerchant ? Math.floor(cost * 0.7) : cost;

  const ticksSince      = state.tick - (state.marketLastRefreshTick ?? state.tick);
  const ticksLeft       = Math.max(0, MARKET_REFRESH_INTERVAL - ticksSince);
  const countdown       = `${Math.floor(ticksLeft / 60)}:${String(ticksLeft % 60).padStart(2, '0')}`;

  const inv             = state.ingredientInventory || {};
  const potInv          = state.potionInventory || [];
  const allSlotsFilled  = state.brewSlots.every(s => s !== null);
  const ownedIngredients = INGREDIENTS.filter(i => (inv[i.id] || 0) > 0);

  return (
    <div className="space-y-4">

      {/* ── ACTIVE POTION banner ── */}
      {state.activePotion && (() => {
        const pot = potionById[state.activePotion.potionId];
        const ticksRemaining = Math.max(0, state.activePotion.expiresAtTick - state.tick);
        return (
          <div className="p-3 rounded-lg" style={{ background: 'rgba(88,28,135,0.3)', border: '1px solid rgba(167,139,250,0.5)' }}>
            <div className="text-xs uppercase tracking-widest mb-1" style={{ color: '#a78bfa' }}>Active Potion</div>
            <div className="flex justify-between items-center">
              <span className="text-sm font-semibold text-white">🧪 {pot?.name}</span>
              <span className="text-xs" style={{ color: '#c4b5fd' }}>{ticksRemaining}s remaining</span>
            </div>
          </div>
        );
      })()}

      {/* ── POTION SATCHEL ── */}
      {potInv.length > 0 && (
        <div className="p-3 rounded-lg" style={{ background: 'rgba(20,15,40,0.7)', border: '1px solid rgba(100,80,140,0.3)' }}>
          <div className="text-xs uppercase tracking-widest mb-2" style={{ color: '#94a3b8' }}>
            Potion Satchel ({potInv.length}/{MAX_POTION_INVENTORY})
          </div>
          <div className="flex flex-wrap gap-2">
            {potInv.map((potionId, i) => {
              const pot     = potionById[potionId];
              const blocked = !!state.activePotion;
              return (
                <button key={i}
                  onClick={() => !blocked && dispatch({ type: 'WORKSHOP_USE_POTION', potionId })}
                  disabled={blocked}
                  title={blocked ? 'A potion is already active.' : `Use ${pot?.name}`}
                  className="px-2 py-1 rounded text-xs transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  style={{ background: 'rgba(88,28,135,0.4)', border: '1px solid rgba(167,139,250,0.5)', color: '#e9d5ff' }}
                >
                  🧪 {pot?.name || potionId}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ── MARKET ── */}
      <div>
        <div className="flex justify-between items-center mb-2">
          <h3 className="text-sm font-bold uppercase tracking-widest" style={{ color: '#fbbf24' }}>Market</h3>
          <span className="text-xs" style={{ color: '#64748b' }}>Refreshes in: {countdown}</span>
        </div>
        {hasMerchant && (
          <div className="text-xs mb-2" style={{ color: '#fbbf24' }}>✦ Merchant — prices −30%</div>
        )}
        <div className="grid grid-cols-2 gap-2">
          {(state.marketSlots || []).map((ingredientId, i) => {
            const ingr  = ingredientById[ingredientId];
            if (!ingr) return null;
            const owned  = inv[ingredientId] || 0;
            const price  = getPrice(ingr.cost);
            const full   = owned >= MAX_INGREDIENT_STACK;
            const canBuy = state.gold >= price && !full;
            return (
              <div key={i} className="p-2 rounded-lg text-xs"
                style={{ background: 'rgba(20,15,40,0.7)', border: '1px solid rgba(100,80,140,0.3)' }}>
                <div className="font-semibold text-white mb-1">{ingr.name}</div>
                <div className="mb-2" style={{ color: RARITY_COLOR[ingr.rarity] }}>{ingr.rarity}</div>
                <div className="flex justify-between items-center">
                  <button
                    onClick={() => dispatch({ type: 'WORKSHOP_BUY_INGREDIENT', ingredientId })}
                    disabled={!canBuy}
                    title={full ? 'Inventory full' : undefined}
                    className="px-2 py-0.5 rounded text-xs transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    style={{ background: 'rgba(251,191,36,0.2)', border: '1px solid rgba(251,191,36,0.4)', color: '#fbbf24' }}
                  >
                    {price}g
                  </button>
                  <span style={{ color: '#64748b' }}>{owned}/{MAX_INGREDIENT_STACK}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ── OWNED INGREDIENTS ── */}
      {ownedIngredients.length > 0 && (
        <div>
          <div className="text-xs uppercase tracking-widest mb-2" style={{ color: '#64748b' }}>Inventory</div>
          <div className="flex flex-wrap gap-2">
            {ownedIngredients.map(ingr => (
              <button key={ingr.id}
                onClick={() => dispatch({ type: 'WORKSHOP_ADD_TO_BREW', ingredientId: ingr.id })}
                disabled={allSlotsFilled}
                className="px-2 py-1 rounded text-xs transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                style={{ background: 'rgba(30,20,50,0.8)', border: '1px solid rgba(100,80,140,0.4)', color: '#c4b5fd' }}
              >
                {ingr.name} ×{inv[ingr.id]}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ── BREWHOUSE ── */}
      <div>
        <h3 className="text-sm font-bold uppercase tracking-widest mb-2" style={{ color: '#a78bfa' }}>Brewhouse</h3>
        <div className="flex gap-2 mb-3">
          {state.brewSlots.map((slotId, i) => {
            const ingr = slotId ? ingredientById[slotId] : null;
            return (
              <div key={i}
                className="flex-1 p-2 rounded-lg text-xs text-center flex flex-col items-center justify-center"
                style={{
                  minHeight: 60,
                  border: slotId ? '1px solid rgba(167,139,250,0.6)' : '1px dashed rgba(100,80,140,0.4)',
                  background: slotId ? 'rgba(88,28,135,0.25)' : 'rgba(15,10,30,0.4)',
                }}>
                {ingr ? (
                  <>
                    <div className="text-white font-semibold mb-1 leading-tight">{ingr.name}</div>
                    <button
                      onClick={() => dispatch({ type: 'WORKSHOP_REMOVE_FROM_BREW', slotIndex: i })}
                      className="text-red-400 hover:text-red-300"
                      style={{ fontSize: '0.65rem' }}
                    >✕ remove</button>
                  </>
                ) : (
                  <span style={{ color: 'rgba(148,163,184,0.4)', fontSize: '0.65rem' }}>Empty</span>
                )}
              </div>
            );
          })}
        </div>
        <button
          onClick={() => dispatch({ type: 'WORKSHOP_BREW' })}
          disabled={!allSlotsFilled}
          className="w-full py-2 rounded font-bold text-xs uppercase tracking-widest transition-all duration-200 disabled:opacity-40 disabled:cursor-not-allowed"
          style={{
            background: allSlotsFilled ? 'rgba(88,28,135,0.6)' : 'rgba(30,20,50,0.4)',
            border: `1px solid ${allSlotsFilled ? 'rgba(167,139,250,0.7)' : 'rgba(100,80,140,0.3)'}`,
            color: allSlotsFilled ? '#e9d5ff' : '#64748b',
          }}
        >
          Brew
        </button>
      </div>

      {/* ── BREW HISTORY ── */}
      {(state.workshopLog || []).length > 0 && (
        <div>
          <div className="text-xs uppercase tracking-widest mb-2" style={{ color: '#64748b' }}>Recent Brews</div>
          <div className="space-y-1 max-h-[140px] overflow-y-auto" style={{ scrollbarWidth: 'thin' }}>
            {(state.workshopLog || []).slice(0, 10).map((entry, i) => {
              const ingNames   = entry.brewIngredients.map(id => ingredientById[id]?.name || id).join(' + ');
              const resultName = entry.result === 'dregs'
                ? 'Dregs'
                : (potionById[entry.result]?.name || entry.result);
              return (
                <div key={i} className="text-xs p-2 rounded"
                  style={{ background: 'rgba(15,10,30,0.5)', border: '1px solid rgba(100,80,140,0.2)' }}>
                  <span style={{ color: '#64748b' }}>{ingNames}</span>
                  <span className="mx-1" style={{ color: '#475569' }}>→</span>
                  <span style={{ color: entry.result === 'dregs' ? '#64748b' : '#c084fc' }}>{resultName}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── RECIPE SCROLL (collapsible) ── */}
      <div style={{ borderTop: '1px solid rgba(100,80,140,0.3)', paddingTop: 0 }}>
        <button
          onClick={() => setScrollOpen(o => !o)}
          className="w-full flex justify-between items-center py-2 text-xs uppercase tracking-widest"
          style={{ color: '#64748b' }}
        >
          <span>Recipe Scroll ({(state.discoveredRecipes || []).length} / 12 discovered)</span>
          <span>{scrollOpen ? '▲' : '▼'}</span>
        </button>
        {scrollOpen && (
          <div className="space-y-2 pb-2">
            {(state.discoveredRecipes || []).length === 0 && (
              <div className="text-xs italic" style={{ color: '#475569' }}>No recipes discovered yet.</div>
            )}
            {(state.discoveredRecipes || []).map(recipeId => {
              const recipe   = RECIPES.find(r => r.id === recipeId);
              const potion   = recipe ? potionById[recipe.outputPotionId] : null;
              const ingNames = recipe
                ? recipe.sortedKey.split('|').map(id => ingredientById[id]?.name || id)
                : [];
              return (
                <div key={recipeId} className="p-2 rounded text-xs"
                  style={{ background: 'rgba(15,10,30,0.5)', border: '1px solid rgba(100,80,140,0.2)' }}>
                  <div className="font-semibold text-white mb-1">{potion?.name}</div>
                  <div className="mb-1" style={{ color: '#94a3b8' }}>{ingNames.join(' + ')}</div>
                  <div className="italic" style={{ color: '#a78bfa' }}>{getPotionEffectText(potion)}</div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

// ── CultivationTab (Ticket 3) ─────────────────────────────────────────────────
export function CultivationTab({ state, dispatch }) {
  const cult       = state.cultivation ?? { rank: 0, qi: 0, totalQiEarned: 0, qiFirstClears: [], cultivationUnlocked: false };
  const rankIndex  = cult.rank;
  const rank       = CULTIVATION.RANKS[rankIndex];
  const nextRank   = CULTIVATION.RANKS[rankIndex + 1];
  const atMaxRank  = !nextRank;
  const shortfall  = nextRank ? Math.max(0, nextRank.qiCost - cult.qi) : 0;

  return (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold" style={{ color: '#c084fc' }}>Cultivation</h3>

      {/* ── Current rank ── */}
      <div className="p-4 rounded-lg" style={{ background: 'rgba(88,28,135,0.25)', border: '1px solid rgba(168,85,247,0.4)' }}>
        <div className="text-xs uppercase tracking-widest mb-1" style={{ color: '#a78bfa' }}>Current Rank</div>
        <div className="text-xl font-bold text-white mb-1">{rank.name}</div>
        <div className="text-sm" style={{ color: '#c4b5fd' }}>Stat cap: {getStatCap(state)}</div>
      </div>

      {/* ── Qi balance ── */}
      <div className="p-3 rounded-lg flex justify-between items-end" style={{ background: 'rgba(20,15,40,0.7)', border: '1px solid rgba(100,80,140,0.3)' }}>
        <div>
          <div className="text-xs uppercase tracking-widest mb-1" style={{ color: '#94a3b8' }}>Qi</div>
          <div className="text-2xl font-bold" style={{ color: '#e9d5ff' }}>{Math.floor(cult.qi)}</div>
        </div>
        <div className="text-xs" style={{ color: '#64748b' }}>{Math.floor(cult.totalQiEarned)} lifetime</div>
      </div>

      {/* ── Next rank / advance ── */}
      {!atMaxRank ? (
        <div className="p-4 rounded-lg" style={{ background: 'rgba(15,10,30,0.7)', border: '1px solid rgba(100,80,140,0.3)' }}>
          <div className="text-xs uppercase tracking-widest mb-2" style={{ color: '#94a3b8' }}>Next Rank</div>
          <div className="flex justify-between items-center mb-2">
            <div>
              <div className="font-semibold text-white">{nextRank.name}</div>
              <div className="text-xs" style={{ color: '#94a3b8' }}>Stat cap → {nextRank.statCap}</div>
            </div>
            <div className="text-sm font-semibold" style={{ color: '#e9d5ff' }}>{nextRank.qiCost} Qi</div>
          </div>
          <button
            onClick={() => dispatch({ type: 'CULTIVATION_ADVANCE' })}
            disabled={shortfall > 0}
            className="w-full py-2 rounded font-bold text-xs uppercase tracking-widest transition-all duration-200 disabled:opacity-40 disabled:cursor-not-allowed"
            style={{
              background: shortfall > 0 ? 'rgba(30,20,50,0.4)' : 'rgba(88,28,135,0.6)',
              border: `1px solid ${shortfall > 0 ? 'rgba(100,80,140,0.3)' : 'rgba(167,139,250,0.7)'}`,
              color: shortfall > 0 ? '#64748b' : '#e9d5ff',
            }}
          >
            {shortfall > 0 ? `Need ${shortfall} more Qi` : 'Advance'}
          </button>
        </div>
      ) : (
        <div className="p-4 rounded-lg text-center italic text-sm" style={{ background: 'rgba(88,28,135,0.25)', border: '1px solid rgba(168,85,247,0.4)', color: '#c4b5fd' }}>
          {rank.flavor}
        </div>
      )}

      {/* ── Ladder ── */}
      <div>
        <div className="text-xs uppercase tracking-widest mb-2" style={{ color: '#64748b' }}>The Ladder</div>
        <div className="space-y-1.5">
          {CULTIVATION.RANKS.map((r, i) => {
            const claimed = i <= rankIndex;
            return (
              <div key={r.id} className="p-2 rounded text-xs"
                style={{
                  background: claimed ? 'rgba(88,28,135,0.2)' : 'rgba(15,10,30,0.5)',
                  border: `1px solid ${claimed ? 'rgba(167,139,250,0.4)' : 'rgba(100,80,140,0.2)'}`,
                }}>
                <div className="flex justify-between items-center">
                  <span className={claimed ? 'font-semibold text-white' : 'text-gray-400'}>
                    {claimed ? '✓ ' : '○ '}{r.name}
                  </span>
                  {i > 0 && <span style={{ color: '#64748b' }}>{r.qiCost} Qi · cap {r.statCap}</span>}
                </div>
                {claimed && r.flavor && (
                  <div className="italic mt-0.5" style={{ color: '#a78bfa' }}>{r.flavor}</div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="text-xs italic" style={{ color: 'rgba(148,163,184,0.5)' }}>
        Qi condenses in the deep floors of the Sunken Citadel.
      </div>
    </div>
  );
}
