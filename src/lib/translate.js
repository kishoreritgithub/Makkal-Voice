// Officer-note translation. Notes are the ONLY free text we pass through; everything else
// the app says is a fixed template. Order: built-in glossary (offline, exact) -> optional
// LLM via the server proxy -> fall back to the original text, clearly marked untranslated.
import { DESIGNATIONS } from './i18n.js'

const G = [
  { en: 'Assigned to Assistant Engineer, Water Supply', ta: 'குடிநீர் வழங்கல் உதவிப் பொறியாளர்கிட்ட கொடுத்திருக்காங்க', hi: 'जल आपूर्ति के सहायक अभियंता को सौंपा गया है' },
  { en: 'Assigned to Junior Engineer, Street Lighting', ta: 'தெருவிளக்கு இளநிலைப் பொறியாளர்கிட்ட கொடுத்திருக்காங்க', hi: 'स्ट्रीट लाइटिंग के कनिष्ठ अभियंता को सौंपा गया है' },
  { en: 'Collection restored', ta: 'குப்பை எடுக்கும் வேலை மறுபடி ஆரம்பிச்சாச்சு', hi: 'कचरा उठाने का काम फिर शुरू हो गया है' },
  { en: 'Work has started', ta: 'வேலை ஆரம்பிச்சாச்சு', hi: 'काम शुरू हो गया है' },
  { en: 'Team will visit the site tomorrow', ta: 'நாளைக்கு குழு நேர்ல வந்து பார்ப்பாங்க', hi: 'कल टीम मौके पर आएगी' },
  { en: 'Site inspection completed', ta: 'இடத்தை பார்வையிட்டு முடிச்சாச்சு', hi: 'मौके का निरीक्षण पूरा हो गया है' },
  { en: 'Material has been ordered', ta: 'தேவையான பொருள் ஆர்டர் பண்ணியாச்சு', hi: 'ज़रूरी सामान मँगवा लिया गया है' },
  { en: 'Work completed', ta: 'வேலை முடிஞ்சுது', hi: 'काम पूरा हो गया है' },
  { en: 'Sent to the department for approval', ta: 'ஒப்புதலுக்காக துறைக்கு அனுப்பியாச்சு', hi: 'मंज़ूरी के लिए विभाग को भेज दिया गया है' },
  { en: 'Pension file sent for approval', ta: 'பென்ஷன் கோப்பு ஒப்புதலுக்கு அனுப்பியாச்சு', hi: 'पेंशन की फ़ाइल मंज़ूरी के लिए भेज दी गई है' },
  { en: 'Pipe repaired', ta: 'குழாய் சரி பண்ணியாச்சு', hi: 'पाइप ठीक कर दिया गया है' },
  { en: 'Street light fixed', ta: 'தெருவிளக்கு சரி பண்ணியாச்சு', hi: 'स्ट्रीट लाइट ठीक कर दी गई है' },
]
// "Assigned to <designation>" for any designation we know about
for (const d of Object.values(DESIGNATIONS)) {
  if (!G.some((g) => g.en === `Assigned to ${d.en}`)) {
    G.push({ en: `Assigned to ${d.en}`, ta: `${d.ta}கிட்ட கொடுத்திருக்காங்க`, hi: `${d.hi} को सौंपा गया है` })
  }
}

export const GLOSSARY = G
export const QUICK_PHRASES = G.slice(3, 12).map((g) => g.en)

const norm = (s) => s.toLowerCase().replace(/[\s.,;:!?'"“”‘’]+/g, ' ').trim()

export const scriptLang = (text) => {
  if (/[஀-௿]/.test(text)) return 'ta'
  if (/[ऀ-ॿ]/.test(text)) return 'hi'
  return 'en'
}

export function glossaryLookup(text, to) {
  const key = norm(text)
  const hit = G.find((g) => norm(g.en) === key || norm(g.ta) === key || norm(g.hi) === key)
  return hit ? hit[to] : null
}

/**
 * @param {{text:string, lang?:string}} note
 * @param {'ta'|'hi'|'en'} to
 * @param {{remote?:{translate:(text:string,from:string,to:string)=>Promise<string|null>}}} opts
 * @returns {Promise<{text:string, lang:string, translated:boolean, original:string}>}
 */
export async function translateNote(note, to, { remote } = {}) {
  const from = note.lang || scriptLang(note.text)
  if (from === to) return { text: note.text, lang: to, translated: true, original: note.text }
  const g = glossaryLookup(note.text, to)
  if (g) return { text: g, lang: to, translated: true, original: note.text }
  if (remote) {
    try {
      const t = await remote.translate(note.text, from, to)
      if (t) return { text: t, lang: to, translated: true, original: note.text }
    } catch {
      /* fall through */
    }
  }
  return { text: note.text, lang: from, translated: false, original: note.text }
}
