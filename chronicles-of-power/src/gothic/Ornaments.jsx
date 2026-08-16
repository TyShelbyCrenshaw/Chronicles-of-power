// Divider + medallion ornaments — ported from the Gothic scratchpad

// ── FILIGREE DIVIDER — subtle diamond-chain rule ───────────────
export const FiligreeDivider = ({ dim = false, color = 'currentColor' }) => (
  <svg
    viewBox="0 0 600 32"
    preserveAspectRatio="xMidYMid meet"
    style={{ width: '100%', height: 32, display: 'block', color, opacity: dim ? 0.35 : 1 }}
    xmlns="http://www.w3.org/2000/svg"
  >
    <line x1="22"  y1="16" x2="262" y2="16" stroke="currentColor" strokeWidth="0.8" opacity="0.4" />
    <line x1="338" y1="16" x2="578" y2="16" stroke="currentColor" strokeWidth="0.8" opacity="0.4" />
    {[65, 108, 155, 205].map(x => <circle key={x} cx={x} cy="16" r="1.5" fill="currentColor" opacity="0.38" />)}
    {[395, 445, 492, 535].map(x => <circle key={x} cx={x} cy="16" r="1.5" fill="currentColor" opacity="0.38" />)}
    <polygon points="272,10 282,16 272,22 262,16" fill="none"   stroke="currentColor" strokeWidth="0.9" opacity="0.55" />
    <polygon points="328,10 338,16 328,22 318,16" fill="none"   stroke="currentColor" strokeWidth="0.9" opacity="0.55" />
    <polygon points="300,3 315,16 300,29 285,16"  fill="none"   stroke="currentColor" strokeWidth="1.3" opacity="0.85" />
    <polygon points="300,8 310,16 300,24 290,16"  fill="currentColor" opacity="0.25" />
    <circle  cx="300" cy="16" r="3.5"            fill="currentColor" opacity="0.95" />
  </svg>
)

// ── ART DECO DIVIDER — graduated arm with center emblem ────────
export const ArtDecoDivider = ({ color = '#a855f7' }) => {
  const leftTicks  = [20, 44, 68, 96, 124, 156, 192, 228]
  const rightTicks = [680, 656, 632, 604, 576, 544, 508, 472]

  return (
    <svg viewBox="0 0 700 44" preserveAspectRatio="xMidYMid meet" style={{ width: '100%', height: 44, display: 'block' }}>
      <defs>
        <linearGradient id="cop-arm-l" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%"   stopColor={color} stopOpacity="0"/>
          <stop offset="18%"  stopColor={color} stopOpacity="0.55"/>
          <stop offset="100%" stopColor={color} stopOpacity="0.7"/>
        </linearGradient>
        <linearGradient id="cop-arm-r" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%"   stopColor={color} stopOpacity="0.7"/>
          <stop offset="82%"  stopColor={color} stopOpacity="0.55"/>
          <stop offset="100%" stopColor={color} stopOpacity="0"/>
        </linearGradient>
      </defs>

      <line x1="0"   y1="22" x2="270" y2="22" stroke="url(#cop-arm-l)" strokeWidth="1.6"/>
      <line x1="430" y1="22" x2="700" y2="22" stroke="url(#cop-arm-r)" strokeWidth="1.6"/>
      <line x1="20"  y1="17" x2="264" y2="17" stroke={color} strokeWidth="0.4" opacity="0.25"/>
      <line x1="436" y1="17" x2="680" y2="17" stroke={color} strokeWidth="0.4" opacity="0.25"/>
      <line x1="20"  y1="27" x2="264" y2="27" stroke={color} strokeWidth="0.4" opacity="0.25"/>
      <line x1="436" y1="27" x2="680" y2="27" stroke={color} strokeWidth="0.4" opacity="0.25"/>

      {leftTicks.map((x, i) => {
        const isMaj = i % 4 === 0
        const h = isMaj ? 10 : (i % 2 === 0 ? 6 : 3.5)
        return <line key={x} x1={x} y1={22 - h/2} x2={x} y2={22 + h/2}
          stroke={color} strokeWidth={isMaj ? 1.1 : 0.6} opacity={isMaj ? 0.7 : 0.32}/>
      })}
      {rightTicks.map((x, i) => {
        const isMaj = i % 4 === 0
        const h = isMaj ? 10 : (i % 2 === 0 ? 6 : 3.5)
        return <line key={x} x1={x} y1={22 - h/2} x2={x} y2={22 + h/2}
          stroke={color} strokeWidth={isMaj ? 1.1 : 0.6} opacity={isMaj ? 0.7 : 0.32}/>
      })}

      <polyline points="264,22 272,22 278,15 292,15 300,22"
        fill="none" stroke={color} strokeWidth="1.5" opacity="0.75" strokeLinejoin="round"/>
      <polyline points="436,22 428,22 422,15 408,15 400,22"
        fill="none" stroke={color} strokeWidth="1.5" opacity="0.75" strokeLinejoin="round"/>

      <rect x="316" y="10" width="68" height="24" fill="none" stroke={color} strokeWidth="1.2" opacity="0.65"/>
      <rect x="324" y="14" width="52" height="16" fill="none" stroke={color} strokeWidth="0.6" opacity="0.35"/>
      <rect x="325" y="15" width="50" height="14" fill={color} opacity="0.06"/>
      {[-18,-12,-6,6,12,18].map(dx => (
        <line key={dx} x1={350+dx} y1="18" x2={350+dx} y2="26" stroke={color} strokeWidth="0.7" opacity="0.4"/>
      ))}
      {[[316,10],[384,10],[316,34],[384,34]].map(([px,py],i) => (
        <circle key={i} cx={px} cy={py} r="1.5" fill={color} opacity="0.6"/>
      ))}
      <circle cx="350" cy="22" r="4.5" fill="none" stroke={color} strokeWidth="1" opacity="0.8"/>
      <circle cx="350" cy="22" r="3"   fill={color} opacity="0.9"/>
      <circle cx="348.5" cy="20.5" r="1.2" fill="white" opacity="0.85"/>
    </svg>
  )
}

// ── ORNATE GATE ARCH — arched frame above the title ───────────
export const OrnateGateArch = ({ width = 400, color = '#e8b830' }) => {
  const h = 60, w = width
  return (
    <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: h, display: 'block' }}
      preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
      <path d={`M10,${h} L10,35 Q10,5 ${w/2},5 Q${w-10},5 ${w-10},35 L${w-10},${h}`}
        fill="none" stroke={color} strokeWidth="1.6" opacity="0.6" />
      <path d={`M22,${h} L22,38 Q22,15 ${w/2},15 Q${w-22},15 ${w-22},38 L${w-22},${h}`}
        fill="none" stroke={color} strokeWidth="0.7" opacity="0.28" />
      <polygon points={`${w/2},2 ${w/2+9},12 ${w/2},18 ${w/2-9},12`}
        fill="none" stroke={color} strokeWidth="1.2" opacity="0.75" />
      <circle cx={w/2} cy={10} r="3" fill={color} opacity="0.9" />
      <rect x="4"    y={h-14} width="12" height="3" fill={color} opacity="0.4" rx="1" />
      <rect x={w-16} y={h-14} width="12" height="3" fill={color} opacity="0.4" rx="1" />
      {[-1,0,1].map(i => (
        <circle key={`l${i}`} cx={10}   cy={h-6+i*4} r="1.5" fill={color} opacity="0.3" />
      ))}
      {[-1,0,1].map(i => (
        <circle key={`r${i}`} cx={w-10} cy={h-6+i*4} r="1.5" fill={color} opacity="0.3" />
      ))}
    </svg>
  )
}

// ── MANDALA MEDALLION — concentric lotus petal rings ──────────
export const MandalaMedallion = ({
  size = 120, primaryColor = '#e8b830', accentColor = '#ff8020',
}) => {
  const petal = (inner, outer, hw) =>
    `M 0 ${-outer} C ${hw} ${-(outer + inner) / 2} ${hw} ${-inner} 0 ${-inner} C ${-hw} ${-inner} ${-hw} ${-(outer + inner) / 2} 0 ${-outer} Z`
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" style={{display:'block'}}>
      <g transform="translate(60,60)">
        <circle r="57" fill="none" stroke={primaryColor} strokeWidth="1.5" opacity="0.55"/>
        <circle r="50" fill="none" stroke={primaryColor} strokeWidth="0.5" opacity="0.2"/>
        {Array.from({length: 12}, (_, i) => (
          <g key={i} transform={`rotate(${i * 30})`}>
            <path d={petal(30, 53, 8)} fill={primaryColor} fillOpacity="0.13" stroke={primaryColor} strokeWidth="0.8" opacity="0.65"/>
          </g>
        ))}
        <circle r="30" fill="none" stroke={primaryColor} strokeWidth="0.5" opacity="0.28"/>
        {Array.from({length: 8}, (_, i) => (
          <g key={i} transform={`rotate(${22.5 + i * 45})`}>
            <path d={petal(17, 32, 6)} fill={accentColor} fillOpacity="0.18" stroke={accentColor} strokeWidth="0.8" opacity="0.8"/>
          </g>
        ))}
        <circle r="17" fill="none" stroke={accentColor} strokeWidth="0.5" opacity="0.4"/>
        {Array.from({length: 6}, (_, i) => (
          <g key={i} transform={`rotate(${i * 60})`}>
            <path d={petal(8, 19, 5)} fill={primaryColor} fillOpacity="0.25" stroke={primaryColor} strokeWidth="0.9" opacity="0.9"/>
          </g>
        ))}
        <circle r="8"   fill={accentColor} fillOpacity="0.3" stroke={accentColor} strokeWidth="1.2" opacity="0.8"/>
        <circle r="4"   fill={accentColor} opacity="0.85"/>
        <circle r="1.8" fill="white" cx="-1.5" cy="-1.5" opacity="0.6"/>
      </g>
    </svg>
  )
}

// ── SUNBURST MEDALLION — radiating from a center ──────────────
export const SunburstMedallion = ({ size = 120, primaryColor = '#e8b830', accentColor = '#ff3d8a' }) => {
  const rays = 24
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" style={{display:'block'}}>
      <defs>
        <radialGradient id="sb-cop-center" cx="50%" cy="50%" r="50%">
          <stop offset="0%"   stopColor={accentColor}  stopOpacity="0.7" />
          <stop offset="60%"  stopColor={primaryColor} stopOpacity="0.2" />
          <stop offset="100%" stopColor={primaryColor} stopOpacity="0"   />
        </radialGradient>
      </defs>
      <circle cx="60" cy="60" r="57" fill="none" stroke={primaryColor} strokeWidth="1.5" opacity="0.6" />
      <circle cx="60" cy="60" r="50" fill="none" stroke={primaryColor} strokeWidth="0.5" opacity="0.2" />
      <circle cx="60" cy="60" r="28" fill="none" stroke={primaryColor} strokeWidth="0.6" opacity="0.3" />
      <circle cx="60" cy="60" r="14" fill="none" stroke={accentColor}  strokeWidth="0.8" opacity="0.5" />
      {Array.from({ length: rays }).map((_, i) => {
        const a = (i / rays) * Math.PI * 2 - Math.PI / 2
        const isLong = i % 2 === 0
        const r1 = 18, r2 = isLong ? 48 : 36
        return (
          <line key={i}
            x1={60 + r1 * Math.cos(a)} y1={60 + r1 * Math.sin(a)}
            x2={60 + r2 * Math.cos(a)} y2={60 + r2 * Math.sin(a)}
            stroke={isLong ? primaryColor : accentColor}
            strokeWidth={isLong ? 1.2 : 0.6}
            opacity={isLong ? 0.65 : 0.35}
          />
        )
      })}
      <circle cx="60" cy="60" r="57" fill="url(#sb-cop-center)" opacity="0.18" />
      <circle cx="60" cy="60" r="9"  fill={accentColor}  opacity="0.7" />
      <circle cx="60" cy="60" r="9"  fill="none" stroke={primaryColor} strokeWidth="1.2" />
      <circle cx="60" cy="60" r="4"  fill={primaryColor} opacity="0.95" />
      <circle cx="57" cy="57" r="2"  fill="white"        opacity="0.55" />
    </svg>
  )
}
