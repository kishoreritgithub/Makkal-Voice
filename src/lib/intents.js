// Rule-based understanding of short, noisy, code-mixed utterances.
// Used first (fast, deterministic, offline). An LLM (via the optional proxy) is only
// asked when these rules come back "unclear", and it may only return an intent label.

const tokenize = (text) => (text.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) || [])

// ---------- yes / no ----------
const STRONG_YES = new Set(['aama', 'aam', 'ama', 'aamam', 'aamaanga', 'seri', 'sari', 'haan', 'haa', 'han',
  'yes', 'yeah', 'yep', 'yup', 'sure', 'correct', 'right', 'sahi', 'theek', 'thik', 'ஆமா', 'ஆம்', 'ஆமாம்',
  'ஆமாங்க', 'சரி', 'சரியா', 'हाँ', 'हां', 'हा', 'ठीक', 'सही', 'जी हाँ'])
const WEAK_YES = new Set(['ji', 'jee', 'ok', 'okay', 'जी', 'ओके'])
const STRONG_NO = new Set(['illa', 'illai', 'illae', 'ille', 'venaam', 'venam', 'vendam', 'nahi', 'nahin', 'no',
  'nope', 'wrong', 'galat', 'thappu', 'இல்ல', 'இல்லை', 'வேணாம்', 'வேண்டாம்', 'தப்பு', 'नहीं', 'नही', 'ना',
  'गलत'])

export function yesNo(text) {
  const toks = tokenize(text)
  let strong = null
  for (const t of toks) {
    if (STRONG_YES.has(t)) strong = 'yes'
    else if (STRONG_NO.has(t)) strong = 'no'
  }
  if (strong) return strong
  for (const t of toks) if (WEAK_YES.has(t)) return 'yes'
  return null
}

// ---------- language ----------
const TA_MARK = new Set(['aama', 'illa', 'seri', 'venaam', 'enna', 'epdi', 'eppo', 'epo', 'sollunga', 'solunga',
  'pesunga', 'irukku', 'irukka', 'ennoda', 'enakku', 'naan', 'neenga', 'unga', 'ungal', 'vendam', 'kudunga',
  'panunga', 'pannunga', 'achu', 'aachu', 'mattum', 'innum', 'inum', 'naalu', 'ettu', 'rendu', 'moonu', 'anju',
  'aaru', 'ezhu', 'onbathu', 'onnu', 'sollu', 'yaaru', 'yaar', 'enga', 'ippo', 'ippothu', 'nilamai', 'nilai',
  'puthu', 'thirumba', 'meendum', 'mella', 'pesu', 'theriyala', 'puriyala', 'kidaikala', 'venum', 'venuma',
  'ennachu', 'nyabagam', 'gnabagam', 'la', 'ku', 'kitta', 'kitte'])
const HI_MARK = new Set(['haan', 'nahi', 'nahin', 'kya', 'hai', 'hain', 'mein', 'main', 'mera', 'meri', 'mujhe',
  'aap', 'aapka', 'bataiye', 'batao', 'bolo', 'bolna', 'kab', 'kaun', 'kahan', 'abhi', 'dobara', 'shikayat',
  'jaankari', 'kripya', 'theek', 'accha', 'acha', 'bhi', 'chahiye', 'kijiye', 'dijiye', 'sakte', 'sakta',
  'paanch', 'chaar', 'saat', 'aath', 'teen', 'shunya', 'kitna', 'kitne', 'phir', 'fir', 'dheere', 'sthiti',
  'naya', 'nai', 'ka', 'ki', 'ko', 'se', 'par', 'tha', 'hua', 'gaya', 'gayi', 'liye', 'yaad', 'dilao'])
const EN_FUNC = new Set(['the', 'is', 'my', 'what', 'please', 'i', 'you', 'status', 'who', 'when', 'how', 'it',
  'to', 'of', 'and', 'can', 'tell', 'me', 'about', 'there', 'any', 'not', 'yet', 'english', 'remind', 'reminder',
  'complaint', 'number', 'update', 'thank', 'thanks', 'nothing', 'that', 'this', 'have', 'has', 'new', 'file'])

const TAMIL_SCRIPT = /[஀-௿]/g
const DEVANAGARI = /[ऀ-ॿ]/g

// 'ta' | 'hi' | 'en' | null (null = neutral: digits, yes/no, names — no language signal)
export function detectLanguage(text) {
  if (!text) return null
  const ta = (text.match(TAMIL_SCRIPT) || []).length
  const hi = (text.match(DEVANAGARI) || []).length
  if (ta || hi) return ta >= hi ? 'ta' : 'hi'
  const toks = tokenize(text)
  let t = 0, h = 0, e = 0
  for (const tok of toks) {
    if (TA_MARK.has(tok) && !(tok === 'la' || tok === 'ku') ) t++
    else if (HI_MARK.has(tok)) h++
    if (EN_FUNC.has(tok)) e++
  }
  // "la"/"ku" only count when something else is Tamil (they are very short and ambiguous)
  if (t > 0 && toks.some((x) => x === 'la' || x === 'ku')) t++
  if (t > 0 && t >= h) return 'ta'
  if (h > 0 && h >= e) return 'hi'
  if (e >= 2) return 'en'
  return null
}

export const normLang = (code) => {
  if (!code) return null
  const c = String(code).toLowerCase().slice(0, 2)
  return c === 'ta' || c === 'hi' || c === 'en' ? c : null
}

// Explicit switch: "Tamil-la pesunga", "English please", "हिंदी में बोलिए"
const LANG_NAMES = {
  ta: ['tamil', 'thamizh', 'tamizh', 'தமிழ்', 'தமிழ்ல', 'தமிழில்', 'தமிழ'],
  hi: ['hindi', 'हिंदी', 'हिन्दी', 'ஹிந்தி', 'ஹிந்தில'],
  en: ['english', 'angilam', 'இங்கிலீஷ்', 'ஆங்கிலம்', 'ஆங்கிலத்துல', 'इंग्लिश', 'अंग्रेज़ी', 'अंग्रेजी'],
}
const LANG_VERBS = ['pesunga', 'pesu', 'sollunga', 'bolo', 'bolna', 'bolein', 'bolie', 'please', 'plz', 'mein', 'me',
  'speak', 'in', 'பேசுங்க', 'பேசு', 'சொல்லுங்க', 'बोलो', 'बोलिए', 'में', 'la', 'ல', 'il']
export function langCommand(text) {
  const toks = tokenize(text)
  if (!toks.length) return null
  for (const [lang, names] of Object.entries(LANG_NAMES)) {
    const hit = toks.some((t) => names.some((n) => t === n || (t.startsWith(n) && n.length >= 4)))
    if (hit && (toks.length <= 6 || toks.some((t) => LANG_VERBS.includes(t)))) return lang
  }
  return null
}

// English loanwords the user actually said (so we can echo them back).
export function usedEnglishWords(text) {
  const out = {}
  const t = (text || '').toLowerCase()
  for (const w of ['complaint', 'status', 'officer', 'team']) if (t.includes(w)) out[w] = true
  return out
}

// ---------- intents ----------
const has = (text, ...needles) => needles.some((n) => text.includes(n))
const rx = (text, re) => re.test(text)

export function globalIntent(text) {
  const t = text.toLowerCase()
  if (rx(t, /\b(start over|restart|from the beginning|shuru se)\b/) || has(t, 'முதல்ல இருந்து', 'फिर से शुरू', 'शुरू से'))
    return 'restart'
  if (rx(t, /\b(slow|slowly|mella|medhuva|dheere|dhire|aaram se)\b/) || has(t, 'மெதுவா', 'மெல்ல', 'धीरे')) return 'slow'
  if (rx(t, /\b(repeat|again|once more|dobara|phir se|fir se|meendum|marubadiyum|thirumba|marupadi)\b/) ||
      has(t, 'மீண்டும்', 'திரும்ப', 'மறுபடி', 'दोबारा', 'फिर से', 'एक बार फिर'))
    return 'repeat'
  return null
}

export function topicIntent(text) {
  const t = text.toLowerCase()
  if (rx(t, /(new|another|fresh|file|register|raise|lodge)\s+(a\s+)?(new\s+)?(complaint|grievance)|puthu complaint|naya shikayat|nai shikayat/) ||
      has(t, 'புது complaint', 'புதிய புகார்', 'புது புகார்', 'नई शिकायत', 'नयी शिकायत'))
    return 'new_complaint'
  if (rx(t, /remind|reminder|nudge|yaad dila|nyabaga|gnabaga|follow ?up|chase|push them/) ||
      has(t, 'ஞாபகப்படுத்', 'நினைவூட்டு', 'याद दिला', 'रिमाइंडर', 'ரிமைண்டர்', 'reminder'))
    return 'remind'
  // the citizen wants to tell the officials something (recorded as THEIR statement, never as an official update)
  if (rx(t, /\b(i (want|would like|wanna) to (add|say|tell|mention)|one more thing|something to add|let me (say|tell|add))\b|\badd (something|a detail|information|details)\b/) ||
      has(t, 'சேர்க்கணும்', 'சொல்லணும்', 'जोड़ना है', 'बताना है', 'कुछ कहना'))
    return 'add'
  if (rx(t, /\bwho\b|yaaru|yaar\b|\bkaun\b|handling|in ?charge/) || has(t, 'யார்', 'कौन'))
    return 'who'
  if (rx(t, /\bwhen\b|eppo|eppothu|\bepo\b|\bkab\b|how long|how many days|deadline|finish/) ||
      has(t, 'எப்போ', 'எப்ப', 'எப்போது', 'कब', 'कब तक'))
    return 'when'
  if (rx(t, /status|update|nilai|nilamai|sthiti|kya hua|kahan tak|ennachu|enna aachu|progress|what happened|where is|jaankari/) ||
      has(t, 'நிலை', 'என்ன ஆச்சு', 'தகவல்', 'स्थिति', 'क्या हुआ', 'जानकारी', 'अपडेट'))
    return 'status'
  if (rx(t, /\b(nothing|no more|that'?s all|thats all|that is all|thank you|thanks|bas|podhum|nandri|shukriya)\b/) ||
      has(t, 'போதும்', 'நன்றி', 'धन्यवाद', 'बस', 'शुक्रिया', 'नहीं चाहिए'))
    return 'done'
  return null
}
