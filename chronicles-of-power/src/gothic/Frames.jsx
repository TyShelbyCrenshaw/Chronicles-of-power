// Corner frame overlays — ported from the Gothic scratchpad
// All positioning is inline; no CSS class dependencies.

const posStyle = (p) => ({
  position: 'absolute',
  ...(p.includes('t') ? { top: 0 } : { bottom: 0 }),
  ...(p.includes('l') ? { left: 0 } : { right: 0 }),
  transformOrigin: '50% 50%',
  transform: `scaleX(${p.includes('r') ? -1 : 1}) scaleY(${p.includes('b') ? -1 : 1})`,
  display: 'block',
  lineHeight: 0,
  pointerEvents: 'none',
})

const CORNERS = ['tl', 'tr', 'bl', 'br']

// ── ARCANE CIRCLE — teal/pink, minimal sci-fi ──────────────────
export const ArcaneFrame = ({ color = '#ec4899' }) => {
  const C = () => (
    <svg width="70" height="70" viewBox="0 0 70 70" fill="none">
      <line x1="0"  y1="1"  x2="46" y2="1"  stroke={color} strokeWidth="1.2" opacity="0.6"/>
      <line x1="1"  y1="0"  x2="1"  y2="46" stroke={color} strokeWidth="1.2" opacity="0.6"/>
      <line x1="8"  y1="8"  x2="36" y2="8"  stroke={color} strokeWidth="0.5" opacity="0.28"/>
      <line x1="8"  y1="8"  x2="8"  y2="36" stroke={color} strokeWidth="0.5" opacity="0.28"/>
      <path d="M46,1 A45,45 0 0 0 1,46" stroke={color} strokeWidth="0.9" opacity="0.35"/>
      <circle cx="1" cy="1" r="10" fill="none" stroke={color} strokeWidth="1"   opacity="0.55"/>
      <circle cx="1" cy="1" r="6"  fill="none" stroke={color} strokeWidth="0.6" opacity="0.3"/>
      {Array.from({length:8}).map((_,i)=>{
        const a=(i/8)*Math.PI*2, x=1+10*Math.cos(a), y=1+10*Math.sin(a)
        return <circle key={i} cx={x} cy={y} r={i%2===0?1.5:0.9} fill={color} opacity={i%2===0?0.75:0.35}/>
      })}
      <circle cx="1" cy="1" r="2.5" fill={color} opacity="0.9"/>
      {[16,26,36].map(v=>(
        <g key={v}>
          <line x1={v} y1="1" x2={v} y2="5" stroke={color} strokeWidth="0.8" opacity="0.35"/>
          <line x1="1" y1={v} x2="5" y2={v} stroke={color} strokeWidth="0.8" opacity="0.35"/>
        </g>
      ))}
    </svg>
  )
  return (
    <div style={{position:'absolute',inset:0,pointerEvents:'none',zIndex:10}} aria-hidden="true">
      {CORNERS.map(p=><div key={p} style={posStyle(p)}><C/></div>)}
    </div>
  )
}

// ── CELESTIAL COMPASS — gold, dashed rails ─────────────────────
export const CelestialFrame = ({ color = '#e8b830' }) => {
  const C = () => (
    <svg width="72" height="72" viewBox="0 0 72 72" fill="none">
      <line x1="0"   y1="1.5" x2="50" y2="1.5" stroke={color} strokeWidth="1.2" opacity="0.55" strokeDasharray="4 3"/>
      <line x1="1.5" y1="0"   x2="1.5" y2="50" stroke={color} strokeWidth="1.2" opacity="0.55" strokeDasharray="4 3"/>
      <line x1="0"   y1="1.5" x2="18" y2="1.5" stroke={color} strokeWidth="1.4" opacity="0.8"  strokeDasharray="0"/>
      <line x1="1.5" y1="0"   x2="1.5" y2="18" stroke={color} strokeWidth="1.4" opacity="0.8"  strokeDasharray="0"/>
      {Array.from({length:8}).map((_,i)=>{
        const a=(i/8)*Math.PI*2-Math.PI/2, isCard=i%2===0
        return <line key={i}
          x1={1.5+(isCard?5:5)*Math.cos(a)} y1={1.5+(isCard?5:5)*Math.sin(a)}
          x2={1.5+(isCard?14:10)*Math.cos(a)} y2={1.5+(isCard?14:10)*Math.sin(a)}
          stroke={color} strokeWidth={isCard?1.2:0.7} opacity={isCard?0.8:0.45}/>
      })}
      <circle cx="1.5" cy="1.5" r="16" fill="none" stroke={color} strokeWidth="0.7" opacity="0.22"/>
      <circle cx="1.5" cy="1.5" r="4"  fill="none" stroke={color} strokeWidth="1"   opacity="0.6"/>
      <circle cx="1.5" cy="1.5" r="1.8" fill={color} opacity="0.95"/>
      {Array.from({length:24}).map((_,i)=>{
        const a=(i/24)*Math.PI*2-Math.PI/2, isMaj=i%6===0
        return <line key={i}
          x1={1.5+14*Math.cos(a)} y1={1.5+14*Math.sin(a)}
          x2={1.5+(14+(isMaj?4:2))*Math.cos(a)} y2={1.5+(14+(isMaj?4:2))*Math.sin(a)}
          stroke={color} strokeWidth={isMaj?0.9:0.5} opacity={isMaj?0.55:0.25}/>
      })}
      <polygon points="50,1.5 53.5,4 50,6.5 46.5,4" fill="none" stroke={color} strokeWidth="0.8" opacity="0.5"/>
      <polygon points="1.5,50 4,53.5 6.5,50 4,46.5" fill="none" stroke={color} strokeWidth="0.8" opacity="0.5"/>
    </svg>
  )
  return (
    <div style={{position:'absolute',inset:0,pointerEvents:'none',zIndex:10}} aria-hidden="true">
      {CORNERS.map(p=><div key={p} style={posStyle(p)}><C/></div>)}
    </div>
  )
}

// ── GOTHIC LANCET — purple, pointed arch motif ─────────────────
export const GothicLancetFrame = ({ color = '#a855f7' }) => {
  const C = () => (
    <svg width="80" height="80" viewBox="0 0 80 80" fill="none">
      <line x1="0"  y1="2"  x2="56" y2="2"  stroke={color} strokeWidth="1.4" opacity="0.6"/>
      <line x1="2"  y1="0"  x2="2"  y2="56" stroke={color} strokeWidth="1.4" opacity="0.6"/>
      <path d="M56,2 Q2,2 2,56" fill="none" stroke={color} strokeWidth="0.7" opacity="0.2"/>
      <line x1="8"  y1="8"  x2="44" y2="8"  stroke={color} strokeWidth="0.5" opacity="0.22"/>
      <line x1="8"  y1="8"  x2="8"  y2="44" stroke={color} strokeWidth="0.5" opacity="0.22"/>
      <circle cx="2"  cy="2"  r="9"  fill="none" stroke={color} strokeWidth="0.9" opacity="0.45"/>
      <circle cx="11" cy="2"  r="5"  fill="none" stroke={color} strokeWidth="0.7" opacity="0.3"/>
      <circle cx="2"  cy="11" r="5"  fill="none" stroke={color} strokeWidth="0.7" opacity="0.3"/>
      <circle cx="2"  cy="2"  r="3"  fill={color} opacity="0.7"/>
      <circle cx="2"  cy="2"  r="1.2" fill="white" opacity="0.7"/>
      {[20,36].map(v=>(
        <g key={v}>
          <line x1={v}   y1="2" x2={v}   y2="9"   stroke={color} strokeWidth="0.7" opacity="0.4"/>
          <path d={`M${v-2.5},9 Q${v},5 ${v+2.5},9`} fill={color} opacity="0.35"/>
          <line x1="2" y1={v}   x2="9"   y2={v}   stroke={color} strokeWidth="0.7" opacity="0.4"/>
          <path d={`M9,${v-2.5} Q5,${v} 9,${v+2.5}`} fill={color} opacity="0.35"/>
        </g>
      ))}
      <path d="M56,2 L60,5 L56,8" fill="none" stroke={color} strokeWidth="0.8" opacity="0.5"/>
      <path d="M2,56 L5,60 L8,56" fill="none" stroke={color} strokeWidth="0.8" opacity="0.5"/>
    </svg>
  )
  return (
    <div style={{position:'absolute',inset:0,pointerEvents:'none',zIndex:10}} aria-hidden="true">
      {CORNERS.map(p=><div key={p} style={posStyle(p)}><C/></div>)}
    </div>
  )
}
