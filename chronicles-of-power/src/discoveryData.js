// ── Hidden Discovery & Breakthrough Framework — content ─────────────────────
// Data only. No logic here — discoveryEngine.js is the only thing that
// interprets this. Every discovery is a small state machine:
//
//   unknown → suspected → discovered → mastered
//
// See discoveryEngine.js for the condition/action type inventory and the
// per-tick evaluation algorithm.

export const DISCOVERY_DEFINITIONS = [
  // ---------------------------------------------------------------------------
  // Qi Awakening (Ticket 3) — the gate from Body Tempering into Cultivation.
  // ---------------------------------------------------------------------------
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
          { type: 'AddLogEntry', message: 'Your body has nothing left to give. And yet something in your chest keeps count of a rhythm you never learned.' },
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
          { type: 'AddLogEntry', message: 'The stillness holds. Beneath the noise of muscle and bone, something older begins to move — and it answers to you.' },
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
          { type: 'AddLogEntry', message: 'You have walked the whole road. What was once a limit is now simply a place you passed through.' },
          { type: 'AppendRunLog' },
          { type: 'TriggerVisualEffect', effect: 'reveal_shimmer', intensity: 'high' },
        ],
      },
    ],
  },
];
