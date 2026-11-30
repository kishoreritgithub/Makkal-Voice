// Turn spoken / transcribed digits (any of our languages, romanized or native script)
// into a plain digit string. "naalu ettu", "char", "double zero", "TN 2026 04817" all work.

const WORDS = {
  // English
  zero: 0, oh: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  // Tamil (romanized)
  poojyam: 0, pujyam: 0, sunna: 0, onnu: 1, oru: 1, ondru: 1, rendu: 2, irandu: 2, moonu: 3, munu: 3,
  mundru: 3, naalu: 4, nalu: 4, naangu: 4, anju: 5, ainthu: 5, aaru: 6, aru: 6, ezhu: 7, yezhu: 7,
  elu: 7, ettu: 8, onbathu: 9, onpathu: 9, ombathu: 9,
  // Hindi (romanized)
  shunya: 0, sifar: 0, ek: 1, do: 2, teen: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhe: 6, chhah: 6,
  che: 6, chhey: 6, saat: 7, sat: 7, aath: 8, aat: 8, nau: 9,
  // Tamil script
  'பூஜ்யம்': 0, 'ஒன்று': 1, 'ஒண்ணு': 1, 'ஒன்னு': 1, 'இரண்டு': 2, 'ரெண்டு': 2, 'மூன்று': 3, 'மூணு': 3,
  'நான்கு': 4, 'நாலு': 4, 'ஐந்து': 5, 'அஞ்சு': 5, 'ஆறு': 6, 'ஏழு': 7, 'எட்டு': 8, 'ஒன்பது': 9, 'ஒம்பது': 9,
  // Devanagari
  'शून्य': 0, 'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पाँच': 5, 'पांच': 5, 'छह': 6, 'छः': 6, 'छे': 6,
  'सात': 7, 'आठ': 8, 'नौ': 9,
}
const MULT = { double: 2, dabal: 2, 'டபுள்': 2, 'डबल': 2, triple: 3, tripal: 3, 'டிரிபிள்': 3, 'ट्रिपल': 3 }

const NATIVE_DIGITS = { '०': 0, '१': 1, '२': 2, '३': 3, '४': 4, '५': 5, '६': 6, '७': 7, '८': 8, '९': 9,
  '௦': 0, '௧': 1, '௨': 2, '௩': 3, '௪': 4, '௫': 5, '௬': 6, '௭': 7, '௮': 8, '௯': 9 }

export function extractDigits(text) {
  if (!text) return ''
  const t = text.toLowerCase().replace(/[०-९௦-௯]/g, (c) => String(NATIVE_DIGITS[c]))
  const tokens = t.match(/[\p{L}\p{M}]+|\d+/gu) || []
  let out = ''
  let mult = 1
  for (const tok of tokens) {
    if (/^\d+$/.test(tok)) {
      out += tok
      mult = 1
    } else if (MULT[tok]) {
      mult = MULT[tok]
    } else if (tok in WORDS) {
      out += String(WORDS[tok]).repeat(mult)
      mult = 1
    } else {
      mult = 1
    }
  }
  return out
}

// "202604817" -> TN-2026-04817 ; "04817" -> TN-2026-04817 (year assumed) ; else null
export function parseComplaintId(digits) {
  if (digits.length === 9 && digits.startsWith('20')) return `TN-${digits.slice(0, 4)}-${digits.slice(4)}`
  if (digits.length === 5) return `TN-2026-${digits}`
  return null
}

export function normalizeMobile(digits) {
  if (digits.length === 10) return digits
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2)
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1)
  return null
}
