// VFO Services brand: the five-circle mark + "VFO SERVICES" logotype.
// `light` renders the white-on-navy variant for dark headers. Presentation only.

// The mark: five rings round a centre, one at the top, traced from the brand
// artwork (Jake 2026-12-04). One copy; the backgrounds of the sign-in pages and the
// PDF header (lib/exportPdf.js) use it too.
export const RINGS = [[0, -38.35], [36.47, -11.85], [22.54, 31.03], [-22.54, 31.03], [-36.47, -11.85]]
// Each ring stops 2.7 short of the centre at the brand's stroke (8), so the strokes
// close the middle. A thinner stroke keeps the same share, or a dot of background
// shows through there (Jake 2026-12-04).
const RING_D = 38.35
export const ringR = (strokeWidth) => RING_D - 2.7 * (strokeWidth / 8)
// The mark's box: x from -77, y from -79, 154 wide, 151 tall.
const VIEW = '-77 -79 154 151'

export function VfoMark({ width = 24, color = '#125ecc', strokeWidth = 8, style, ...rest }) {
  return (
    <svg width={width} height={(width * 151) / 154} viewBox={VIEW} fill="none" aria-hidden="true" style={style} {...rest}>
      {RINGS.map(([cx, cy]) => (
        <circle key={`${cx},${cy}`} cx={cx} cy={cy} r={ringR(strokeWidth)} stroke={color} strokeWidth={strokeWidth} />
      ))}
    </svg>
  )
}

export default function VfoWordmark({ size = 20, showServices = true, light = false, onClick, style = {} }) {
  const mark = light ? '#ffffff' : '#125ecc'
  const vfo = light ? '#ffffff' : '#125ecc'
  const services = light ? 'rgba(255,255,255,0.62)' : '#7aa3e0'
  return (
    <span
      onClick={onClick}
      style={{
        display: 'inline-flex', alignItems: 'center', gap: `${Math.round(size * 0.45)}px`,
        userSelect: 'none', cursor: onClick ? 'pointer' : 'default', lineHeight: 1, ...style,
      }}
    >
      <VfoMark width={size * 1.15} color={mark} />
      <span style={{ fontFamily: 'Inter, sans-serif', fontSize: `${size}px`, letterSpacing: '0.04em', whiteSpace: 'nowrap' }}>
        <span style={{ fontWeight: 800, color: vfo }}>VFO</span>
        {showServices && <span style={{ fontWeight: 400, color: services }}>SERVICES</span>}
      </span>
    </span>
  )
}
