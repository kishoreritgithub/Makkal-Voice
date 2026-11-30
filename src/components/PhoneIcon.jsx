// Astryx's semantic icon set has no phone glyph; Icon accepts any SVG component and styles it.
export default function PhoneIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="M5 4h3.2l1.6 4-2 1.3a11 11 0 005.9 5.9l1.3-2 4 1.6V18a2 2 0 01-2 2A15 15 0 013 6a2 2 0 012-2z" />
    </svg>
  )
}
