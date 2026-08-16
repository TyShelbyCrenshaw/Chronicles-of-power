// Animated gothic background — pure SVG + CSS, no external deps

function seededRng(seed) {
  let s = (seed ^ 0xdeadbeef) | 0
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) | 0
    return (s >>> 0) / 0xFFFFFFFF
  }
}

const STARS = (() => {
  const rng = seededRng(42)
  return Array.from({ length: 180 }, (_, i) => ({
    x: rng() * 100,
    y: rng() * 100,
    r: rng() * 1.4 + 0.25,
    op: rng() * 0.55 + 0.15,
    twinkle: i % 7 === 0 ? 'tw-a' : i % 5 === 0 ? 'tw-b' : i % 3 === 0 ? 'tw-c' : null,
  }))
})()

// A handful of larger "named" bright stars
const BRIGHT = [
  { x: 12, y: 18, r: 2.2, color: '#c8d8f0' },
  { x: 88, y: 12, r: 2.0, color: '#e8b830' },
  { x: 45, y: 8,  r: 1.8, color: '#c8d8f0' },
  { x: 72, y: 78, r: 2.4, color: '#a855f7' },
  { x: 22, y: 85, r: 2.0, color: '#ec4899' },
  { x: 95, y: 55, r: 1.6, color: '#c8d8f0' },
  { x: 55, y: 92, r: 1.9, color: '#e8b830' },
]

export function GothicBackground() {
  return (
    <>
      <style>{`
        @keyframes tw-a {
          0%,100% { opacity: 0.8; } 50% { opacity: 0.2; }
        }
        @keyframes tw-b {
          0%,100% { opacity: 0.5; } 33% { opacity: 0.9; } 66% { opacity: 0.15; }
        }
        @keyframes tw-c {
          0%,100% { opacity: 0.35; } 50% { opacity: 0.75; }
        }
        @keyframes orb-drift-1 {
          0%   { transform: translate(0px, 0px) scale(1); }
          33%  { transform: translate(60px, -40px) scale(1.15); }
          66%  { transform: translate(-30px, 50px) scale(0.9); }
          100% { transform: translate(0px, 0px) scale(1); }
        }
        @keyframes orb-drift-2 {
          0%   { transform: translate(0px, 0px) scale(1); }
          25%  { transform: translate(-80px, 30px) scale(1.2); }
          75%  { transform: translate(40px, -60px) scale(0.85); }
          100% { transform: translate(0px, 0px) scale(1); }
        }
        @keyframes orb-drift-3 {
          0%   { transform: translate(0px, 0px) scale(1); }
          40%  { transform: translate(50px, 70px) scale(1.1); }
          80%  { transform: translate(-60px, -20px) scale(0.95); }
          100% { transform: translate(0px, 0px) scale(1); }
        }
        @keyframes radial-pulse {
          0%,100% { opacity: 0.12; transform: scale(1); }
          50%      { opacity: 0.22; transform: scale(1.04); }
        }
        @keyframes ring-spin {
          from { transform: rotate(0deg); }
          to   { transform: rotate(360deg); }
        }
        @keyframes ring-spin-rev {
          from { transform: rotate(0deg); }
          to   { transform: rotate(-360deg); }
        }
        .bg-orb-1 { animation: orb-drift-1 22s ease-in-out infinite; }
        .bg-orb-2 { animation: orb-drift-2 31s ease-in-out infinite; }
        .bg-orb-3 { animation: orb-drift-3 27s ease-in-out infinite; }
        .bg-pulse  { animation: radial-pulse 8s ease-in-out infinite; }
        .bg-ring-a { animation: ring-spin     90s linear infinite; transform-origin: center; }
        .bg-ring-b { animation: ring-spin-rev 60s linear infinite; transform-origin: center; }
      `}</style>

      {/* Fixed full-screen backdrop */}
      <div style={{
        position: 'fixed', inset: 0, zIndex: 0, overflow: 'hidden',
        background: 'radial-gradient(ellipse at 40% 30%, #1a0a2e 0%, #0d0118 40%, #060010 100%)',
        pointerEvents: 'none',
      }}>

        {/* Drifting gradient orbs */}
        <div className="bg-orb-1" style={{
          position: 'absolute', top: '15%', left: '20%',
          width: 600, height: 600, borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(168,85,247,0.18) 0%, transparent 70%)',
        }}/>
        <div className="bg-orb-2" style={{
          position: 'absolute', top: '50%', right: '10%',
          width: 500, height: 500, borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(236,72,153,0.14) 0%, transparent 70%)',
        }}/>
        <div className="bg-orb-3" style={{
          position: 'absolute', bottom: '10%', left: '35%',
          width: 400, height: 400, borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(232,184,48,0.10) 0%, transparent 70%)',
        }}/>

        {/* Star field SVG */}
        <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
          viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice">

          {/* Background stars */}
          {STARS.map((s, i) => (
            <circle key={i} cx={s.x} cy={s.y} r={s.r * 0.015}
              fill="white"
              opacity={s.op}
              style={s.twinkle ? { animation: `${s.twinkle} ${2.5 + (i % 5)}s ease-in-out infinite` } : undefined}
            />
          ))}

          {/* Bright named stars with glow */}
          {BRIGHT.map((b, i) => (
            <g key={i}>
              <circle cx={b.x} cy={b.y} r={b.r * 0.025} fill={b.color} opacity="0.15"/>
              <circle cx={b.x} cy={b.y} r={b.r * 0.015} fill={b.color} opacity="0.9"
                style={{ animation: `tw-a ${3 + i}s ease-in-out infinite` }}/>
              {/* 4-spike cross */}
              {[0,1,2,3].map(j => {
                const a = (j / 4) * Math.PI * 2
                return (
                  <line key={j}
                    x1={b.x} y1={b.y}
                    x2={b.x + 0.05 * Math.cos(a)} y2={b.y + 0.05 * Math.sin(a)}
                    stroke={b.color} strokeWidth="0.008" opacity="0.6"/>
                )
              })}
            </g>
          ))}

          {/* Faint constellation lines */}
          <g opacity="0.08" stroke="#c8d8f0" strokeWidth="0.02">
            <line x1="12" y1="18" x2="22" y2="85"/>
            <line x1="12" y1="18" x2="45" y2="8"/>
            <line x1="45" y1="8"  x2="88" y2="12"/>
            <line x1="88" y1="12" x2="95" y2="55"/>
            <line x1="95" y1="55" x2="72" y2="78"/>
            <line x1="72" y1="78" x2="55" y2="92"/>
            <line x1="22" y1="85" x2="55" y2="92"/>
          </g>
        </svg>

        {/* Slow-rotating rings at screen center — purely decorative */}
        <div style={{
          position: 'absolute', top: '50%', left: '50%',
          transform: 'translate(-50%, -50%)',
          width: '80vmax', height: '80vmax',
          opacity: 0.04,
        }}>
          <svg viewBox="0 0 200 200" width="100%" height="100%" className="bg-ring-a">
            <circle cx="100" cy="100" r="96" fill="none" stroke="#a855f7" strokeWidth="0.4"
              strokeDasharray="8 6"/>
            <circle cx="100" cy="100" r="86" fill="none" stroke="#ec4899" strokeWidth="0.25"
              strokeDasharray="3 9"/>
            {Array.from({length: 24}).map((_,i) => {
              const a = (i/24)*Math.PI*2
              return <line key={i}
                x1={100+82*Math.cos(a)} y1={100+82*Math.sin(a)}
                x2={100+96*Math.cos(a)} y2={100+96*Math.sin(a)}
                stroke="#a855f7" strokeWidth="0.3" opacity="0.5"/>
            })}
          </svg>
        </div>

        <div style={{
          position: 'absolute', top: '50%', left: '50%',
          transform: 'translate(-50%, -50%)',
          width: '60vmax', height: '60vmax',
          opacity: 0.05,
        }}>
          <svg viewBox="0 0 200 200" width="100%" height="100%" className="bg-ring-b">
            <circle cx="100" cy="100" r="96" fill="none" stroke="#e8b830" strokeWidth="0.35"
              strokeDasharray="12 4"/>
            {Array.from({length: 8}).map((_,i) => {
              const a = (i/8)*Math.PI*2
              return <polygon key={i}
                points={`${100+96*Math.cos(a)},${100+96*Math.sin(a)} ${100+90*Math.cos(a-0.08)},${100+90*Math.sin(a-0.08)} ${100+90*Math.cos(a+0.08)},${100+90*Math.sin(a+0.08)}`}
                fill="#e8b830" opacity="0.7"/>
            })}
          </svg>
        </div>

        {/* Radial pulse from center */}
        <div className="bg-pulse" style={{
          position: 'absolute', top: '50%', left: '50%',
          transform: 'translate(-50%,-50%)',
          width: '120vmax', height: '120vmax', borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(168,85,247,0.08) 0%, transparent 60%)',
        }}/>
      </div>
    </>
  )
}
