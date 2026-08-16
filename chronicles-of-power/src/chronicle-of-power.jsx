import React, { useState, useEffect, useReducer, useRef } from 'react';
import { SAVE_KEY, TICK_INTERVAL, SIM_ENABLED, SIM_SPEED, TRAINING_ACTIVITIES, DUNGEONS } from './gameData';
import { initialState, gameReducer, getXPForLevel, buildRunLogExport, ticksToTime, getStatCap } from './gameLogic';
import { StatBar, ActiveBonusesPanel, TrainingTab, DungeonsTab, CompanionsTab, EquipmentTab, WorkshopTab, CultivationTab } from './components';
import { GothicLancetFrame, CelestialFrame, ArcaneFrame } from './gothic/Frames';
import { ArtDecoDivider, FiligreeDivider, OrnateGateArch, MandalaMedallion } from './gothic/Ornaments';
import { GothicBackground } from './gothic/Background';
import { EffectStyles } from './gothic/EffectStyles';
import { useDiscoveryEffects } from './useDiscoveryEffects';
import { EFFECT_SLOTS } from './discoveryPresentation';

// ── Gear icon SVG (no emoji — consistent sizing) ───────────────
function GearIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="3"/>
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>
    </svg>
  )
}

// ── Settings button with SVG bracket corners ───────────────────
function SettingsButton({ onClick }) {
  const C = '#a855f7'
  return (
    <button
      onClick={onClick}
      style={{ position: 'relative', isolation: 'isolate' }}
      className="group flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-purple-200 transition-all duration-200 hover:text-white"
    >
      {/* Bracket corners */}
      <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', overflow: 'visible', pointerEvents: 'none' }}
        viewBox="0 0 100 40" preserveAspectRatio="none">
        {/* TL */}
        <polyline points="0,12 0,0 12,0"   fill="none" stroke={C} strokeWidth="1.5" opacity="0.7"/>
        {/* TR */}
        <polyline points="88,0 100,0 100,12" fill="none" stroke={C} strokeWidth="1.5" opacity="0.7"/>
        {/* BL */}
        <polyline points="0,28 0,40 12,40"  fill="none" stroke={C} strokeWidth="1.5" opacity="0.7"/>
        {/* BR */}
        <polyline points="88,40 100,40 100,28" fill="none" stroke={C} strokeWidth="1.5" opacity="0.7"/>
        {/* Hover glow fill */}
        <rect x="1" y="1" width="98" height="38"
          fill={C} fillOpacity="0"
          className="group-hover:fill-opacity-[0.08] transition-all duration-200"
          rx="2"/>
      </svg>
      <GearIcon />
      Settings
    </button>
  )
}

export default function ChronicleOfPower() {
  const [state, dispatch] = useReducer(gameReducer, initialState);
  const [showSettings, setShowSettings] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [logCopied, setLogCopied] = useState(false);
  const [simMode, setSimMode] = useState(SIM_ENABLED);
  const [simSpeed, setSimSpeed] = useState(SIM_SPEED);
  const simSpeedRef = useRef(simSpeed);
  const simModeRef = useRef(simMode);
  const prevSimState = useRef(null);
  const stateRef = useRef(state);
  useEffect(() => { simSpeedRef.current = simSpeed; }, [simSpeed]);
  useEffect(() => { simModeRef.current = simMode; }, [simMode]);
  useEffect(() => { stateRef.current = state; }, [state]);

  useEffect(() => {
    const ms = simMode ? TICK_INTERVAL / simSpeed : TICK_INTERVAL;
    const interval = setInterval(() => dispatch({ type: 'TICK' }), ms);
    return () => clearInterval(interval);
  }, [simMode, simSpeed]);

  useEffect(() => {
    if (!SIM_ENABLED) return;
    const keyMap = { z: 10, x: 20, c: 30, v: 40, b: 50, n: 100, m: 200 };
    const onDown = (e) => {
      if (e.repeat) return;
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const speed = keyMap[e.key.toLowerCase()];
      if (speed !== undefined && prevSimState.current === null) {
        prevSimState.current = { speed: simSpeedRef.current, mode: simModeRef.current };
        setSimSpeed(speed);
        setSimMode(true);
      }
    };
    const onUp = (e) => {
      if (keyMap[e.key.toLowerCase()] !== undefined && prevSimState.current !== null) {
        setSimSpeed(prevSimState.current.speed);
        setSimMode(prevSimState.current.mode);
        prevSimState.current = null;
      }
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, []);

  useEffect(() => {
    const saveInterval = setInterval(() => {
      localStorage.setItem(SAVE_KEY, JSON.stringify(stateRef.current));
    }, 10000);
    return () => clearInterval(saveInterval);
  }, []);

  useEffect(() => {
    const saved = localStorage.getItem(SAVE_KEY);
    if (saved) {
      try { dispatch({ type: 'LOAD_SAVE', saveData: JSON.parse(saved) }); }
      catch (e) { console.error('Failed to load save:', e); }
    }
  }, []);

  // ── Discovery presentation suppression (Ticket 2 §7.3) ──────────────────
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false
  );
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReducedMotion(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  const effectsSuppressed = (SIM_ENABLED && simMode) || reducedMotion;
  const { getSlotClass, getSlotStyle } = useDiscoveryEffects(state, dispatch, effectsSuppressed);

  const xpNeeded = getXPForLevel(state.level);
  const xpPercent = (state.xp / xpNeeded) * 100;
  const statCap = getStatCap(state);

  const secretsFound = (state.discoveries || []).filter(d =>
    ['focus_revealed', 'scholar_staff_synergy', 'warrior_sword_synergy', 'merchant_discovered'].includes(d)
  ).length;

  return (
    <div
      style={{ position: 'relative', zIndex: 1, ...getSlotStyle(EFFECT_SLOTS.GLOBAL) }}
      className={`min-h-screen text-white p-4 ${getSlotClass(EFFECT_SLOTS.GLOBAL)}`}
    >
      <EffectStyles />
      <GothicBackground />

      {/* ── HEADER ─────────────────────────────────────────────── */}
      <div className="max-w-7xl mx-auto mb-4">

        {/* Gate arch above title */}
        <OrnateGateArch color="#a855f7" />

        {/* Title row */}
        <div className="flex justify-between items-center -mt-2 mb-3 px-2">

          {/* Left medallion + title */}
          <div className="flex items-center gap-3">
            <div style={{ opacity: 0.85, flexShrink: 0 }}>
              <MandalaMedallion size={56} primaryColor="#a855f7" accentColor="#ec4899" />
            </div>
            <div>
              <h1 style={{
                fontSize: 'clamp(1.6rem, 4vw, 2.4rem)',
                fontWeight: 800,
                letterSpacing: '0.04em',
                textTransform: 'uppercase',
                background: 'linear-gradient(135deg, #c084fc 0%, #f472b6 40%, #e8b830 80%, #c084fc 100%)',
                backgroundSize: '200% auto',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
                backgroundClip: 'text',
                textShadow: 'none',
                animation: 'title-shimmer 6s linear infinite',
              }}>
                Chronicle of Power
              </h1>
              <style>{`
                @keyframes title-shimmer {
                  0%   { background-position: 0% center; }
                  100% { background-position: 200% center; }
                }
                @keyframes glow-pulse {
                  0%,100% { box-shadow: 0 0 8px rgba(168,85,247,0.4), 0 0 20px rgba(168,85,247,0.15); }
                  50%     { box-shadow: 0 0 14px rgba(236,72,153,0.5), 0 0 30px rgba(236,72,153,0.2); }
                }
              `}</style>
              <p style={{ fontSize: '0.7rem', letterSpacing: '0.2em', color: '#a855f7', opacity: 0.7, textTransform: 'uppercase' }}>
                ✦ Idle RPG Chronicle ✦
              </p>
            </div>
          </div>

          {/* Right medallion + settings */}
          <div className="flex items-center gap-3">
            <SettingsButton onClick={() => setShowSettings(true)} />
            <div style={{ opacity: 0.85, flexShrink: 0 }}>
              <MandalaMedallion size={56} primaryColor="#e8b830" accentColor="#a855f7" />
            </div>
          </div>
        </div>

        {/* XP / Level bar */}
        <div className="relative bg-slate-800/60 rounded-lg p-4 backdrop-blur overflow-hidden"
          style={{ border: '1px solid rgba(168,85,247,0.25)', animation: 'glow-pulse 6s ease-in-out infinite' }}>
          <CelestialFrame color="#e8b830" />
          <div className="flex justify-between items-center mb-2">
            <span className="text-xl font-semibold text-purple-200">Level {state.level}</span>
            <span className="text-sm" style={{ color: '#e8b830' }}>{state.gold} ✦ Gold</span>
          </div>
          <div className="w-full bg-slate-900/70 rounded-full h-3" style={{ border: '1px solid rgba(168,85,247,0.2)' }}>
            <div
              style={{
                width: `${xpPercent}%`,
                background: 'linear-gradient(90deg, #7c3aed, #a855f7, #ec4899)',
                boxShadow: '0 0 10px rgba(168,85,247,0.6)',
              }}
              className="h-3 rounded-full transition-all duration-300"
            />
          </div>
          <div className="text-xs mt-1" style={{ color: 'rgba(168,85,247,0.7)' }}>{state.xp} / {xpNeeded} XP</div>
        </div>

        <div className="mt-3">
          <ArtDecoDivider color="#a855f7" />
        </div>
      </div>

      {/* ── THREE COLUMNS ──────────────────────────────────────── */}
      <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-3 gap-4">

        {/* Left — Stats */}
        <div className={`relative rounded-lg p-4 overflow-hidden ${getSlotClass(EFFECT_SLOTS.STATS_PANEL)}`}
          style={{ background: 'rgba(15,10,30,0.75)', backdropFilter: 'blur(12px)', border: '1px solid rgba(168,85,247,0.2)', ...getSlotStyle(EFFECT_SLOTS.STATS_PANEL) }}>
          <GothicLancetFrame color="#a855f7" />
          <h2 className="text-xl font-bold mb-3" style={{ color: '#c084fc', letterSpacing: '0.05em', textTransform: 'uppercase', fontSize: '0.95rem' }}>
            ⚔ Character Stats
          </h2>
          <div className="space-y-2">
            <StatBar label="Strength"     value={Math.floor(state.strength)}     color="red"    cap={statCap} />
            <StatBar label="Intelligence" value={Math.floor(state.intelligence)} color="blue"   cap={statCap} />
            <StatBar label="Vitality"     value={Math.floor(state.vitality)}     color="green"  cap={statCap} />
            <StatBar label="Agility"      value={Math.floor(state.agility)}      color="yellow" cap={statCap} />
            {state.focusDiscovered && (
              <StatBar label="Focus" value={Math.floor(state.focus)} color="purple" />
            )}
          </div>

          {state.currentActivity && (
            <div className="mt-3"><FiligreeDivider color="#a855f7" /></div>
          )}
          {state.currentActivity && (
            <div className="mt-1 p-3 rounded-lg" style={{ background: 'rgba(88,28,135,0.3)', border: '1px solid rgba(168,85,247,0.4)' }}>
              <div className="text-sm font-semibold mb-1" style={{ color: '#c084fc' }}>Current Activity:</div>
              <div className="text-white">
                {state.currentActivity === 'training' && TRAINING_ACTIVITIES[state.trainingActivity]?.name}
                {state.currentActivity === 'dungeon' && `${DUNGEONS[state.currentDungeon]?.name} — Floor ${state.currentFloor + 1}`}
              </div>
              {state.currentActivity === 'dungeon' && (
                <div className="text-xs mt-1" style={{ color: '#c084fc' }}>Combat in {3 - state.combatTimer}s…</div>
              )}
              <button
                onClick={() => dispatch({ type: 'STOP_ACTIVITY' })}
                className="mt-2 w-full px-3 py-1 rounded text-sm transition-colors"
                style={{ background: 'rgba(220,38,38,0.6)', border: '1px solid rgba(239,68,68,0.4)' }}
                onMouseEnter={e => e.target.style.background = 'rgba(220,38,38,0.8)'}
                onMouseLeave={e => e.target.style.background = 'rgba(220,38,38,0.6)'}
              >
                Stop
              </button>
            </div>
          )}

          <div className="mt-3"><FiligreeDivider color="#a855f7" /></div>
          <ActiveBonusesPanel state={state} />
        </div>

        {/* Center — Main Content */}
        <div className={`relative rounded-lg p-4 overflow-hidden ${getSlotClass(EFFECT_SLOTS.CENTER_PANEL)}`}
          style={{ background: 'rgba(15,10,30,0.75)', backdropFilter: 'blur(12px)', border: '1px solid rgba(232,184,48,0.2)', ...getSlotStyle(EFFECT_SLOTS.CENTER_PANEL) }}>
          <CelestialFrame color="#e8b830" />
          <style>{`
            @keyframes workshop-tab-glow {
              0%,100% { box-shadow: 0 0 6px rgba(251,191,36,0.6), 0 0 14px rgba(251,191,36,0.3); }
              50%     { box-shadow: 0 0 12px rgba(251,191,36,0.9), 0 0 24px rgba(251,191,36,0.5); }
            }
          `}</style>
          <div className="flex gap-2 mb-4 flex-wrap">
            {['training', 'dungeons', 'companions', 'equipment',
              ...(state.workshopUnlocked ? ['workshop'] : []),
              ...(state.cultivation?.cultivationUnlocked ? ['cultivation'] : [])
            ].map(tab => {
              const isActive   = state.selectedTab === tab;
              const isWorkshop = tab === 'workshop';
              const glowing    = isWorkshop &&
                state.workshopUnlockTick !== null &&
                state.tick - state.workshopUnlockTick < 60;

              const slot = `tab_${tab}`;
              return (
                <button
                  key={tab}
                  onClick={() => dispatch({ type: 'CHANGE_TAB', tab })}
                  className={`relative px-4 py-2 rounded font-semibold transition-all duration-200 text-sm ${getSlotClass(slot)}`}
                  style={{
                    ...(isActive ? {
                      background: 'linear-gradient(135deg, rgba(124,58,237,0.7), rgba(168,85,247,0.5))',
                      color: '#f3e8ff',
                      border: '1px solid rgba(168,85,247,0.6)',
                      boxShadow: '0 0 12px rgba(168,85,247,0.3)',
                      letterSpacing: '0.05em',
                      textTransform: 'uppercase',
                      fontSize: '0.75rem',
                    } : {
                      background: 'rgba(30,20,50,0.5)',
                      color: isWorkshop ? '#fbbf24' : '#94a3b8',
                      border: `1px solid ${isWorkshop ? 'rgba(251,191,36,0.35)' : 'rgba(100,80,140,0.25)'}`,
                      letterSpacing: '0.05em',
                      textTransform: 'uppercase',
                      fontSize: '0.75rem',
                      animation: glowing ? 'workshop-tab-glow 1.2s ease-in-out infinite' : undefined,
                    }),
                    ...getSlotStyle(slot),
                  }}
                >
                  {tab.charAt(0).toUpperCase() + tab.slice(1)}
                </button>
              );
            })}
          </div>
          <div className="min-h-[400px]">
            {state.selectedTab === 'training'      && <TrainingTab      state={state} dispatch={dispatch} />}
            {state.selectedTab === 'dungeons'      && <DungeonsTab      state={state} dispatch={dispatch} />}
            {state.selectedTab === 'companions'    && <CompanionsTab    state={state} dispatch={dispatch} />}
            {state.selectedTab === 'equipment'     && <EquipmentTab     state={state} dispatch={dispatch} />}
{state.selectedTab === 'workshop'      && <WorkshopTab      state={state} dispatch={dispatch} />}
            {state.selectedTab === 'cultivation'   && <CultivationTab   state={state} dispatch={dispatch} />}
          </div>
        </div>

        {/* Right — Activity Log */}
        <div className={`relative rounded-lg p-4 overflow-hidden ${getSlotClass(EFFECT_SLOTS.LOG_PANEL)}`}
          style={{ background: 'rgba(15,10,30,0.75)', backdropFilter: 'blur(12px)', border: '1px solid rgba(236,72,153,0.2)', ...getSlotStyle(EFFECT_SLOTS.LOG_PANEL) }}>
          <ArcaneFrame color="#ec4899" />
          <h2 className="text-xl font-bold mb-3" style={{ color: '#f9a8d4', letterSpacing: '0.05em', textTransform: 'uppercase', fontSize: '0.95rem' }}>
            ✦ Activity Log
          </h2>
          <div className="space-y-1 text-sm max-h-[500px] overflow-y-auto" style={{ scrollbarWidth: 'thin', scrollbarColor: 'rgba(236,72,153,0.3) transparent' }}>
            {state.activityLog.length === 0 && (
              <div className="italic" style={{ color: 'rgba(236,72,153,0.5)' }}>Your journey begins…</div>
            )}
            {state.activityLog.map((log, i) => (
              <div key={i} className="pb-1" style={{ color: '#e2e8f0', borderBottom: '1px solid rgba(236,72,153,0.1)' }}>{log}</div>
            ))}
          </div>
          <div className="mt-3"><FiligreeDivider color="#ec4899" /></div>
          <div className="mt-1 p-3 rounded" style={{ background: 'rgba(30,10,30,0.6)', border: '1px solid rgba(236,72,153,0.15)' }}>
            <div className="text-xs mb-1" style={{ color: 'rgba(236,72,153,0.6)', letterSpacing: '0.1em', textTransform: 'uppercase' }}>Secrets Uncovered</div>
            <div className="text-sm" style={{ color: '#c084fc' }}>{secretsFound} / 4 hidden systems discovered</div>
          </div>
        </div>
      </div>

      {/* ── SETTINGS MODAL ─────────────────────────────────────── */}
      {showSettings && (
        <div className="fixed inset-0 flex items-center justify-center z-50 p-4"
          style={{ background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(4px)' }}>
          <div className="relative max-w-md w-full overflow-hidden rounded-xl"
            style={{
              background: 'linear-gradient(160deg, #0f0a1e 0%, #1a0a2e 60%, #0a0818 100%)',
              border: '1px solid rgba(168,85,247,0.4)',
              boxShadow: '0 0 40px rgba(168,85,247,0.2), 0 0 80px rgba(168,85,247,0.08)',
            }}>
            <GothicLancetFrame color="#a855f7" />

            {/* Modal header */}
            <div className="relative px-6 pt-6 pb-4">
              {/* Arch above modal title */}
              <OrnateGateArch color="#a855f7" />
              <div className="flex justify-between items-center mt-1">
                <div className="flex items-center gap-3">
                  <MandalaMedallion size={40} primaryColor="#a855f7" accentColor="#ec4899" />
                  <div>
                    <h2 style={{
                      fontSize: '1.3rem', fontWeight: 800,
                      letterSpacing: '0.08em', textTransform: 'uppercase',
                      background: 'linear-gradient(90deg, #c084fc, #f472b6)',
                      WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
                      backgroundClip: 'text',
                    }}>
                      Settings
                    </h2>
                    <p style={{ fontSize: '0.65rem', letterSpacing: '0.15em', color: 'rgba(168,85,247,0.5)', textTransform: 'uppercase' }}>
                      Chronicle Config
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => { setShowSettings(false); setConfirmReset(false); }}
                  style={{
                    width: 32, height: 32, borderRadius: '50%',
                    background: 'rgba(168,85,247,0.15)',
                    border: '1px solid rgba(168,85,247,0.4)',
                    color: '#c084fc', fontSize: '1.2rem', lineHeight: 1,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    cursor: 'pointer', transition: 'all 0.2s',
                  }}
                  onMouseEnter={e => { e.currentTarget.style.background = 'rgba(168,85,247,0.3)'; e.currentTarget.style.color = '#fff'; }}
                  onMouseLeave={e => { e.currentTarget.style.background = 'rgba(168,85,247,0.15)'; e.currentTarget.style.color = '#c084fc'; }}
                >
                  ×
                </button>
              </div>
              <div className="mt-3"><ArtDecoDivider color="#a855f7" /></div>
            </div>

            {/* Modal body */}
            <div className="px-6 pb-6 space-y-3">
              {!confirmReset ? (
                <>
                  {/* Run Log section */}
                  <div className="p-4 rounded-lg" style={{ background: 'rgba(20,40,20,0.5)', border: '1px solid rgba(34,197,94,0.2)' }}>
                    <h3 className="text-sm font-bold mb-2 uppercase tracking-widest" style={{ color: '#4ade80' }}>
                      ◈ Run Log
                    </h3>
                    <p className="text-sm mb-1" style={{ color: '#94a3b8' }}>Copy a structured log of this run — paste it to Claude for balance analysis.</p>
                    <p className="text-xs mb-3" style={{ color: 'rgba(148,163,184,0.5)' }}>{(state.runLog || []).length} events recorded · tick {state.tick || 0} · {ticksToTime(state.tick || 0)}</p>
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(buildRunLogExport(state));
                        setLogCopied(true);
                        setTimeout(() => setLogCopied(false), 2000);
                      }}
                      className="w-full px-4 py-2 rounded font-semibold transition-all duration-200 text-sm"
                      style={{
                        background: logCopied ? 'rgba(34,197,94,0.4)' : 'rgba(22,101,52,0.6)',
                        border: `1px solid ${logCopied ? 'rgba(74,222,128,0.6)' : 'rgba(34,197,94,0.3)'}`,
                        color: '#4ade80',
                        letterSpacing: '0.05em',
                      }}
                    >
                      {logCopied ? '✓ Copied!' : '◈ Copy Run Log'}
                    </button>
                  </div>

                  <div><FiligreeDivider color="#a855f7" dim /></div>

                  {/* Sim Speed — only visible when running npm run dev:sim */}
                  {SIM_ENABLED && (
                    <>
                      <div className="p-4 rounded-lg" style={{ background: 'rgba(40,25,5,0.5)', border: '1px solid rgba(251,146,60,0.25)' }}>
                        <h3 className="text-sm font-bold mb-2 uppercase tracking-widest" style={{ color: '#fb923c' }}>
                          ◈ Sim Mode
                        </h3>
                        <div className="mb-3">
                          <div className="flex justify-between text-xs mb-1" style={{ color: 'rgba(148,163,184,0.6)' }}>
                            <span>Tick speed multiplier</span>
                            <span style={{ color: '#fb923c' }}>{simSpeed}×</span>
                          </div>
                          <input
                            type="range"
                            min="1"
                            max="200"
                            step="1"
                            value={simSpeed}
                            onChange={e => setSimSpeed(Number(e.target.value))}
                            className="w-full"
                            style={{ accentColor: '#fb923c' }}
                          />
                          <div className="flex justify-between text-xs mt-1" style={{ color: 'rgba(148,163,184,0.3)' }}>
                            <span>1×</span>
                            <span>200×</span>
                          </div>
                        </div>
                        <div className="mb-3 grid grid-cols-7 gap-1 text-center">
                          {[['Z','10'],['X','20'],['C','30'],['V','40'],['B','50'],['N','100'],['M','200']].map(([key, val]) => (
                            <div key={key} className="rounded py-1" style={{ background: 'rgba(251,146,60,0.08)', border: '1px solid rgba(251,146,60,0.2)' }}>
                              <div className="text-xs font-bold" style={{ color: '#fb923c' }}>{key}</div>
                              <div className="text-xs" style={{ color: 'rgba(148,163,184,0.5)' }}>{val}×</div>
                            </div>
                          ))}
                        </div>
                        <button
                          onClick={() => setSimMode(m => !m)}
                          className="w-full px-4 py-2 rounded font-semibold transition-all duration-200 text-sm"
                          style={{
                            background: simMode ? 'rgba(251,146,60,0.2)' : 'rgba(30,20,10,0.6)',
                            border: `1px solid ${simMode ? 'rgba(251,146,60,0.6)' : 'rgba(251,146,60,0.2)'}`,
                            color: simMode ? '#fb923c' : 'rgba(251,146,60,0.4)',
                            letterSpacing: '0.05em',
                          }}
                        >
                          {simMode ? `⚡ ${simSpeed}× Speed — ON` : `◻ ${simSpeed}× Speed — OFF`}
                        </button>
                      </div>
                      <div><FiligreeDivider color="#a855f7" dim /></div>
                    </>
                  )}

                  {/* Danger Zone */}
                  <div className="p-4 rounded-lg" style={{ background: 'rgba(40,10,10,0.5)', border: '1px solid rgba(239,68,68,0.2)' }}>
                    <h3 className="text-sm font-bold mb-2 uppercase tracking-widest" style={{ color: '#f87171' }}>
                      ◈ Danger Zone
                    </h3>
                    <p className="text-sm mb-3" style={{ color: '#94a3b8' }}>Permanently deletes all progress and resets the game.</p>
                    <button
                      onClick={() => setConfirmReset(true)}
                      className="w-full px-4 py-2 rounded font-semibold transition-all duration-200 text-sm"
                      style={{
                        background: 'rgba(127,29,29,0.6)',
                        border: '1px solid rgba(239,68,68,0.3)',
                        color: '#f87171',
                        letterSpacing: '0.05em',
                      }}
                      onMouseEnter={e => e.currentTarget.style.background = 'rgba(153,27,27,0.8)'}
                      onMouseLeave={e => e.currentTarget.style.background = 'rgba(127,29,29,0.6)'}
                    >
                      Clear All Progress
                    </button>
                  </div>

                  <div><FiligreeDivider color="#a855f7" dim /></div>

                  {/* About */}
                  <div className="p-4 rounded-lg" style={{ background: 'rgba(10,20,40,0.5)', border: '1px solid rgba(96,165,250,0.2)' }}>
                    <h3 className="text-sm font-bold mb-2 uppercase tracking-widest" style={{ color: '#60a5fa' }}>
                      ◈ About
                    </h3>
                    <p className="text-sm" style={{ color: '#94a3b8' }}>Chronicle of Power v1.3</p>
                    <p className="text-xs mt-2" style={{ color: 'rgba(148,163,184,0.5)' }}>Auto-saves every 10 seconds.</p>
                  </div>
                </>
              ) : (
                <div className="p-4 rounded-lg" style={{ background: 'rgba(60,0,0,0.5)', border: '1px solid rgba(239,68,68,0.5)', boxShadow: '0 0 20px rgba(239,68,68,0.1)' }}>
                  <h3 className="font-bold mb-3 uppercase tracking-widest text-sm" style={{ color: '#f87171' }}>
                    ⚠ Are you sure?
                  </h3>
                  <ul className="text-sm mb-4 space-y-1" style={{ color: '#94a3b8' }}>
                    <li style={{ borderLeft: '2px solid rgba(239,68,68,0.4)', paddingLeft: 8 }}>Level {state.level} character</li>
                    <li style={{ borderLeft: '2px solid rgba(239,68,68,0.4)', paddingLeft: 8 }}>{state.gold} gold</li>
                    <li style={{ borderLeft: '2px solid rgba(239,68,68,0.4)', paddingLeft: 8 }}>All stats, equipment, and dungeon progress</li>
                    <li style={{ borderLeft: '2px solid rgba(239,68,68,0.4)', paddingLeft: 8 }}>{secretsFound} / 4 secrets discovered</li>
                  </ul>
                  <div className="flex gap-3">
                    <button
                      onClick={() => setConfirmReset(false)}
                      className="flex-1 px-4 py-2 rounded font-semibold transition-all text-sm"
                      style={{ background: 'rgba(30,20,50,0.8)', border: '1px solid rgba(168,85,247,0.3)', color: '#c084fc' }}
                    >
                      Cancel
                    </button>
                    <button
                      onClick={() => { dispatch({ type: 'RESET_GAME' }); setShowSettings(false); setConfirmReset(false); }}
                      className="flex-1 px-4 py-2 rounded font-semibold transition-all text-sm"
                      style={{ background: 'rgba(153,27,27,0.8)', border: '1px solid rgba(239,68,68,0.5)', color: '#fca5a5' }}
                      onMouseEnter={e => e.currentTarget.style.background = 'rgba(185,28,28,0.9)'}
                      onMouseLeave={e => e.currentTarget.style.background = 'rgba(153,27,27,0.8)'}
                    >
                      Delete Everything
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
