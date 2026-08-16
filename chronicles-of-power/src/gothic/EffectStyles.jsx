import React from 'react';

// ── Discovery Presentation Layer — keyframes ─────────────────────────────────
// Mounted once near the top of ChronicleOfPower's returned tree. Matches the
// existing inline-<style> idiom in this codebase (see title-shimmer /
// glow-pulse / workshop-tab-glow in chronicle-of-power.jsx) — no CSS file, no
// CSS module, no styling dependency.
//
// Every animated magnitude is scaled by var(--fx-intensity, 1) so the
// low/normal/high mapping in discoveryPresentation.js actually does something.
// Only box-shadow, opacity, filter, background-position, and transform:scale()
// are animated — never layout properties.
export function EffectStyles() {
  return (
    <style>{`
      @media (prefers-reduced-motion: no-preference) {
        /* ── suspected: ambiguous, low-amplitude — must not read as a badge ── */
        @keyframes fx-glow-soft-kf {
          0%, 100% {
            box-shadow: 0 0 calc(5px * var(--fx-intensity, 1)) rgba(168, 85, 247, calc(0.28 * var(--fx-intensity, 1))),
                        0 0 calc(12px * var(--fx-intensity, 1)) rgba(168, 85, 247, calc(0.12 * var(--fx-intensity, 1)));
          }
          50% {
            box-shadow: 0 0 calc(10px * var(--fx-intensity, 1)) rgba(168, 85, 247, calc(0.5 * var(--fx-intensity, 1))),
                        0 0 calc(22px * var(--fx-intensity, 1)) rgba(168, 85, 247, calc(0.2 * var(--fx-intensity, 1)));
          }
        }
        .fx-glow-soft { animation: fx-glow-soft-kf 3.4s ease-in-out infinite; }

        /* ── escalated ambiguity: faster, higher amplitude ── */
        @keyframes fx-pulse-kf {
          0%, 100% {
            box-shadow: 0 0 calc(6px * var(--fx-intensity, 1)) rgba(236, 72, 153, calc(0.35 * var(--fx-intensity, 1))),
                        0 0 calc(16px * var(--fx-intensity, 1)) rgba(236, 72, 153, calc(0.18 * var(--fx-intensity, 1)));
            filter: brightness(1);
          }
          50% {
            box-shadow: 0 0 calc(16px * var(--fx-intensity, 1)) rgba(236, 72, 153, calc(0.75 * var(--fx-intensity, 1))),
                        0 0 calc(34px * var(--fx-intensity, 1)) rgba(236, 72, 153, calc(0.35 * var(--fx-intensity, 1)));
            filter: brightness(calc(1 + 0.08 * var(--fx-intensity, 1)));
          }
        }
        .fx-pulse { animation: fx-pulse-kf 1.1s ease-in-out infinite; }

        /* ── reveal: a sweep across a gradient overlay, echoing title-shimmer ── */
        @keyframes fx-shimmer-kf {
          0%   { background-position: 0% center; opacity: calc(0.7 * var(--fx-intensity, 1)); }
          100% { background-position: 200% center; opacity: calc(0.7 * var(--fx-intensity, 1)); }
        }
        .fx-shimmer { position: relative; }
        .fx-shimmer::after {
          content: '';
          position: absolute;
          inset: 0;
          pointer-events: none;
          background: linear-gradient(120deg,
            transparent 30%,
            rgba(232, 184, 48, calc(0.4 * var(--fx-intensity, 1))) 50%,
            transparent 70%);
          background-size: 250% 250%;
          animation: fx-shimmer-kf 2.4s linear infinite;
        }

        /* ── breakthrough: single non-repeating bloom that settles ── */
        @keyframes fx-flare-kf {
          0% {
            box-shadow: 0 0 0 rgba(232, 184, 48, 0);
            filter: brightness(1);
            transform: scale(1);
          }
          35% {
            box-shadow: 0 0 calc(30px * var(--fx-intensity, 1)) rgba(232, 184, 48, calc(0.7 * var(--fx-intensity, 1))),
                        0 0 calc(60px * var(--fx-intensity, 1)) rgba(168, 85, 247, calc(0.3 * var(--fx-intensity, 1)));
            filter: brightness(calc(1 + 0.12 * var(--fx-intensity, 1)));
            transform: scale(calc(1 + 0.015 * var(--fx-intensity, 1)));
          }
          100% {
            box-shadow: 0 0 0 rgba(232, 184, 48, 0);
            filter: brightness(1);
            transform: scale(1);
          }
        }
        .fx-flare {
          animation: fx-flare-kf 1.7s cubic-bezier(0.22, 1, 0.36, 1) 1;
          animation-fill-mode: forwards;
        }
      }
    `}</style>
  );
}
