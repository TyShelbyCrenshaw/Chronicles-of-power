// ── Discovery Presentation Layer — data ──────────────────────────────────────
// Data only, mirroring the discoveryData.js / discoveryEngine.js split.
// Maps effect names (authored by hand in discoveryData.js's TriggerVisualEffect
// actions) onto a named UI slot, a CSS class, a duration, and a priority.

// Named UI regions an effect may target. An effect requesting an unknown slot
// is dropped with a console.warn. (No `achievements` tab exists in src/ as of
// this ticket — confirmed by repo-wide grep — so no slot is defined for it.)
export const EFFECT_SLOTS = {
  GLOBAL:         'global',        // the outermost app container
  STATS_PANEL:    'stats_panel',   // left column
  CENTER_PANEL:   'center_panel',  // center column
  LOG_PANEL:      'log_panel',     // right column
  TAB_TRAINING:   'tab_training',
  TAB_DUNGEONS:   'tab_dungeons',
  TAB_COMPANIONS: 'tab_companions',
  TAB_EQUIPMENT:  'tab_equipment',
  TAB_WORKSHOP:   'tab_workshop',
};

// [effectName]: { slot, className, durationMs, priority }
export const EFFECT_REGISTRY = {
  hint_glow_soft:       { slot: EFFECT_SLOTS.GLOBAL, className: 'fx-glow-soft', durationMs: 4000, priority: 10 },
  hint_pulse:           { slot: EFFECT_SLOTS.GLOBAL, className: 'fx-pulse',     durationMs: 3000, priority: 20 },
  reveal_shimmer:       { slot: EFFECT_SLOTS.GLOBAL, className: 'fx-shimmer',   durationMs: 2500, priority: 40 },
  breakthrough_flare:   { slot: EFFECT_SLOTS.GLOBAL, className: 'fx-flare',     durationMs: 1800, priority: 60 },
};

// Maps the `intensity` field TriggerVisualEffect records to the --fx-intensity
// custom property consumed by the keyframes in gothic/EffectStyles.jsx.
export const INTENSITY_SCALE = { low: 0.4, normal: 1, high: 1.6 };
