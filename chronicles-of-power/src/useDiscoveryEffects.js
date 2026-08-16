import { useState, useEffect, useRef, useCallback } from 'react';
import { EFFECT_REGISTRY, INTENSITY_SCALE } from './discoveryPresentation';

const REAPER_INTERVAL_MS = 250;
const MAX_ACTIVE = 8;

let _nextKey = 1;

/**
 * Drains discoveryEngine.pendingEffects into ephemeral React state and returns
 * a slot-class lookup.
 *
 * Active effects live in component state, not reducer state — a page reload
 * mid-animation loses the animation, which is intended (see Ticket 2 §4). The
 * pendingEffects queue itself is drained via CONSUME_DISCOVERY_EFFECTS so it
 * never grows past its 32-entry cap.
 *
 * @param  {object}   state      - full game state
 * @param  {function}  dispatch   - reducer dispatch
 * @param  {boolean}  suppressed - true while sim mode or reduced-motion is active;
 *                                 the queue still drains, nothing renders
 * @returns {{ getSlotClass: (slot: string) => string,
 *             getSlotStyle: (slot: string) => object }}
 */
export function useDiscoveryEffects(state, dispatch, suppressed) {
  const [active, setActive] = useState([]);
  const reaperRef = useRef(null);

  const pending = state?.discoveryEngine?.pendingEffects;

  useEffect(() => {
    if (!pending || pending.length === 0) return;

    if (!suppressed) {
      const now = Date.now();
      const resolved = pending
        .map(effect => {
          const def = EFFECT_REGISTRY[effect.effect];
          if (!def) {
            console.warn(`[discoveryPresentation] unknown effect "${effect.effect}" — dropped`);
            return null;
          }
          const scale = INTENSITY_SCALE[effect.intensity] ?? INTENSITY_SCALE.normal;
          return {
            key: _nextKey++,
            slot: def.slot,
            className: def.className,
            priority: def.priority,
            intensity: scale,
            expiresAt: now + def.durationMs,
            addedAt: now,
          };
        })
        .filter(Boolean);

      if (resolved.length > 0) {
        setActive(prev => {
          let next = [...prev, ...resolved];
          if (next.length > MAX_ACTIVE) {
            // Drop lowest-priority, oldest-first on ties, until back at cap.
            next = [...next]
              .sort((a, b) => (b.priority - a.priority) || (b.addedAt - a.addedAt))
              .slice(0, MAX_ACTIVE);
          }
          return next;
        });
      }
    }

    dispatch({ type: 'CONSUME_DISCOVERY_EFFECTS' });
  }, [pending, suppressed, dispatch]);

  useEffect(() => {
    if (active.length === 0) {
      if (reaperRef.current) {
        clearInterval(reaperRef.current);
        reaperRef.current = null;
      }
      return;
    }
    if (reaperRef.current) return;
    reaperRef.current = setInterval(() => {
      const now = Date.now();
      setActive(prev => prev.filter(e => e.expiresAt > now));
    }, REAPER_INTERVAL_MS);
    return () => {
      if (reaperRef.current) {
        clearInterval(reaperRef.current);
        reaperRef.current = null;
      }
    };
  }, [active.length]);

  const getWinner = useCallback((slot) => {
    let winner = null;
    for (const e of active) {
      if (e.slot !== slot) continue;
      if (!winner || e.priority > winner.priority ||
          (e.priority === winner.priority && e.addedAt > winner.addedAt)) {
        winner = e;
      }
    }
    return winner;
  }, [active]);

  const getSlotClass = useCallback((slot) => getWinner(slot)?.className || '', [getWinner]);
  const getSlotStyle = useCallback((slot) => {
    const winner = getWinner(slot);
    return winner ? { '--fx-intensity': winner.intensity } : {};
  }, [getWinner]);

  return { getSlotClass, getSlotStyle };
}
