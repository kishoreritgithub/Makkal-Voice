// All spoken lines live here as fixed templates. The LLM never writes these.
// Registers are everyday spoken (not formal written) Tamil / Hindi.
import { daysSince } from './clock.js'

export const LANGS = {
  ta: { code: 'ta', bcp: 'ta-IN', chip: 'தமிழ்', english: 'Tamil' },
  hi: { code: 'hi', bcp: 'hi-IN', chip: 'हिंदी', english: 'Hindi' },
  en: { code: 'en', bcp: 'en-IN', chip: 'English', english: 'English' },
}
export const LANG_CODES = ['ta', 'hi', 'en']

export const MONTHS = {
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  ta: ['ஜனவரி', 'பிப்ரவரி', 'மார்ச்', 'ஏப்ரல்', 'மே', 'ஜூன்', 'ஜூலை', 'ஆகஸ்ட்', 'செப்டம்பர்', 'அக்டோபர்', 'நவம்பர்', 'டிசம்பர்'],
  hi: ['जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'],
}

export function fmtDate(ymd, lang) {
  const [, m, d] = ymd.split('-').map(Number)
  if (lang === 'ta') return `${MONTHS.ta[m - 1]} ${d}`
  if (lang === 'hi') return `${d} ${MONTHS.hi[m - 1]}`
  return `${d} ${MONTHS.en[m - 1]}`
}

export const TYPES = {
  water: { en: 'water supply', ta: 'குடிநீர்', hi: 'पानी की आपूर्ति', short: { en: 'water', ta: 'குடிநீர்', hi: 'पानी' } },
  streetlight: { en: 'street light', ta: 'தெருவிளக்கு', hi: 'स्ट्रीट लाइट', short: { en: 'street light', ta: 'தெருவிளக்கு', hi: 'स्ट्रीट लाइट' } },
  garbage: { en: 'garbage', ta: 'குப்பை', hi: 'कचरा', short: { en: 'garbage', ta: 'குப்பை', hi: 'कचरा' } },
  pension: { en: 'pension', ta: 'பென்ஷன்', hi: 'पेंशन', short: { en: 'pension', ta: 'பென்ஷன்', hi: 'पेंशन' } },
  drainage: { en: 'drainage', ta: 'வடிகால்', hi: 'नाली', short: { en: 'drainage', ta: 'வடிகால்', hi: 'नाली' } },
}

export const DESIGNATIONS = {
  ae_water: { en: 'Assistant Engineer, Water Supply', ta: 'குடிநீர் வழங்கல் உதவிப் பொறியாளர்', hi: 'जल आपूर्ति के सहायक अभियंता' },
  je_light: { en: 'Junior Engineer, Street Lighting', ta: 'தெருவிளக்கு இளநிலைப் பொறியாளர்', hi: 'स्ट्रीट लाइटिंग के कनिष्ठ अभियंता' },
  si_waste: { en: 'Sanitary Inspector, Solid Waste', ta: 'திடக்கழிவு சுகாதார ஆய்வாளர்', hi: 'ठोस कचरा स्वच्छता निरीक्षक' },
  po_pension: { en: 'Pension Officer, Social Welfare', ta: 'சமூக நலத்துறை பென்ஷன் அதிகாரி', hi: 'समाज कल्याण पेंशन अधिकारी' },
}

export const STATUS_LABEL = {
  received: { en: 'Received', ta: 'பதிவாகியுள்ளது', hi: 'दर्ज हुई' },
  in_progress: { en: 'In progress', ta: 'நடைமுறையில்', hi: 'प्रक्रिया में' },
  awaiting_confirmation: { en: 'Work complete: awaiting citizen confirmation', ta: 'வேலை முடிஞ்சது: குடிமக்கள் உறுதிக்காக காத்திருக்கு', hi: 'काम पूरा: नागरिक की पुष्टि बाकी' },
  resolved: { en: 'Resolved (citizen confirmed)', ta: 'தீர்ந்தது (உறுதியாச்சு)', hi: 'हल (पुष्टि हुई)' },
}

// Words the user may say in English; if they did, we echo the English word.
export function lex(lang, used = {}) {
  if (lang === 'en') {
    return { complaint: 'complaint', status: 'status', officer: 'officer', team: 'team' }
  }
  if (lang === 'ta') {
    return {
      complaint: 'complaint',
      status: used.status ? 'status' : 'நிலைமை',
      officer: used.officer ? 'officer' : 'அதிகாரி',
      team: used.team ? 'team' : 'குழு',
    }
  }
  return {
    complaint: used.complaint ? 'complaint' : 'शिकायत',
    status: used.status ? 'status' : 'स्थिति',
    officer: used.officer ? 'officer' : 'अधिकारी',
    team: used.team ? 'team' : 'टीम',
  }
}

// Tamil suffix glue: "officer-கிட்ட" for Latin words, "அதிகாரிகிட்ட" for Tamil.
const suf = (word, s) => (/[A-Za-z]$/.test(word) ? `${word}-${s}` : `${word}${s}`)

export const spokenId = (id) => {
  const [, year, num] = id.split('-')
  return `T N, ${year}, ${num.split('').join(' ')}`
}

export const ordinalWord = {
  ta: ['', 'ஒன்னு', 'ரெண்டு', 'மூணு', 'நாலு'],
  hi: ['', 'एक', 'दो', 'तीन', 'चार'],
  en: ['', 'one', 'two', 'three', 'four'],
}

const STR = {
  en: {
    noisy: () => "It's noisy. Hold the phone closer.",
    didnt: () => "I didn't catch that. Please say it again.",
    threeDigits: () => 'Three digits at a time. First three?',
    nextThree: () => 'Next three?',
    lastThree: () => 'Last three?',
    useKeypad: () => 'Please use the keypad.',
    useButtons: () => 'Please use the buttons.',
    tapMic: () => 'Tap the mic when ready.',
    askId: (_, w) => `Please tell me your ${w.complaint} number.`,
    askIdShort: (_, w) => `${cap(w.complaint)} number, please.`,
    readId: ({ spoken }) => `${spoken}. Correct?`,
    idRetry: () => 'Okay, please say it again.',
    idNotFound: () => "I can't find that number. Say your registered mobile number.",
    askMobile: () => 'Please say your registered mobile number.',
    askMobileShort: () => 'Registered mobile number?',
    mobileNotFound: () => "I can't find that mobile number. Please say it again.",
    askOtp: () => 'I sent an OTP to your phone. Please say it.',
    askOtpShort: () => 'The OTP, please.',
    otpWrong: () => 'That OTP is wrong. Please say it again.',
    pick: ({ n, list }) => `You have ${n}: ${list}. Which one?`,
    pickShort: () => 'Which one?',
    askLast4: () => 'Say the last four digits of your registered mobile.',
    askLast4Short: () => 'Last four digits of your mobile?',
    mismatch: () => "That doesn't match. Please say it again.",
    refuse: () => "I can't share details without verification.",
    statusAssigned: ({ officer, date }) => `With the ${officer}. Last update ${date}.`,
    statusReceived: ({ date }) => `Registered ${date}. Not yet given to an officer.`,
    resolvedHead: ({ date }) => `Resolved ${date}. Officer note:`,
    // Pending update -> the app nudges the support team. nudgeSent is only ever said AFTER the
    // nudge has been saved to the queue; nudgeFailed is said when it could not be.
    nudgePending: ({ days }) => `No update for ${days} days.`,
    nudgeSent: ({ time }) => `I asked the responsible officials for an update at ${time}.`,
    awaitedNoDate: () => "I can't say when it will come.",
    nudgedBefore: ({ when, time }) =>
      when === 'today'
        ? `The officials were already asked for an update today at ${time}.`
        : 'The officials were already asked for an update yesterday.',
    nudgeFailed: () =>
      "I couldn't reach the officials' queue, so no request was sent. Nothing has been asked of them yet.",
    resolvedNoNudge: ({ date }) => `It is recorded as resolved on ${date}. There is no pending update to nudge.`,
    anything: () => 'Anything else?',
    anythingShort: () => 'Anything else?',
    thanks: () => 'Thank you for your time. Goodbye.',
    who: ({ officer }) => `It is with the ${officer}.`,
    whoNone: () => 'It has not been given to an officer yet.',
    when: () => "No date given yet. I can't promise one.",
    newComplaint: () => "I can't register new complaints. I can only follow up on one that is already filed.",
    clarify: () => 'Status, nudge, or something else?',
    other: () => 'I can only help with the status of a filed complaint, and nudging the support team.',
    backend: () => "I can't get the status right now.",
    okay: () => 'Okay.',
    askWhat: () => 'What would you like to know?',
    notOverdue: ({ date }) => `Updated recently, on ${date}. No nudge needed yet.`,
    updateHead: ({ type }) => `The support team has posted an update on your ${type} complaint:`,
    langSwitched: () => 'Sure, English it is.',
    restart: () => "Okay, let's start again.",
    greet: () => 'Hello! Please tell me your complaint number.',
    greetExtra: () => ['Tamil-la pesalaam.', 'Hindi mein bhi bol sakte hain.'],
    slowAck: () => 'Speaking slowly.',
    // ---- phone-call flows (outbound follow-up, resolution confirmation, citizen statements) ----
    // generic on purpose: nothing about the grievance is said until the person is verified
    obGreet: () => 'Hello, this is Makkal Voice, calling about a grievance filed on the government portal.',
    obRef: ({ type, spoken }) => `This is about your ${type} grievance, ${spoken}.`,
    obIdentity: () => 'Am I speaking with the person who filed it?',
    obIdentityShort: () => 'Is this the person who filed it?',
    obWrongPerson: () => "Sorry to disturb you. I can't share anything with anyone else. Goodbye.",
    obAskLast4: () => 'For your security, say the last four digits of your registered mobile.',
    officialUpdateHead: ({ date }) => `Latest official update, recorded ${date}:`,
    noNewUpdate: ({ date }) => `There is no new official update since ${date}.`,
    noOfficialUpdate: () => 'There is no official update yet.',
    withinReview: ({ date }) =>
      `Your grievance is still within its review period. A routine status enquiry becomes possible on ${date}.`,
    canAddInfo: () => 'You can still tell me anything you would like to add, and I will record it for the officials.',
    askAdd: () => 'Would you like to add anything for the officials, or ask me something?',
    askAddShort: () => 'Anything to add or ask?',
    stmtAsk: () => 'Please tell me what you would like to add.',
    stmtMore: () => 'Can you tell me the exact place, or any detail that will help the officials?',
    stmtHeard: ({ text }) => `I understood: “${text}”.`,
    stmtNote: () => 'I will record this as your own statement for the officials to review. It is not an official update.',
    stmtCorrect: () => 'Is that correct?',
    stmtSaved: () => 'Recorded. The officials will review it.',
    stmtRetry: () => 'Okay, please tell me again.',
    stmtDiscard: () => 'Okay, I have not recorded it.',
    completionHead: ({ date }) => `The officials have recorded that the work is complete, on ${date}. Their note:`,
    resolutionAsk: () => 'Has the issue actually been resolved?',
    resolutionAskShort: () => 'Is the issue resolved?',
    resolutionThanks: () => 'Thank you for confirming. I will record the grievance as resolved.',
    unresolvedAsk: () =>
      "I'm sorry to hear that. Please tell me what is still not resolved. It will go to the officials and the grievance stays open.",
    unresolvedSaved: () => 'Recorded. The grievance stays open for the officials to review.',
    leaveOpen: () => "I'll leave it open for now. The officials will follow up.",
    closedLine: ({ date }) => `This grievance was confirmed resolved on ${date}.`,
  },
  ta: {
    noisy: () => 'ஒரே சத்தமா இருக்கு. போனை கிட்ட பிடிங்க.',
    didnt: () => 'புரியல. திரும்பவும் சொல்லுங்க.',
    threeDigits: () => 'மூணு மூணு நம்பரா சொல்லுங்க. முதல் மூணு?',
    nextThree: () => 'அடுத்த மூணு?',
    lastThree: () => 'கடைசி மூணு?',
    useKeypad: () => 'கீபேடை அழுத்துங்க.',
    useButtons: () => 'பட்டனை அழுத்துங்க.',
    tapMic: () => 'ரெடியானதும் மைக்கை தட்டுங்க.',
    askId: (_, w) => `உங்க ${w.complaint} number சொல்லுங்க.`,
    askIdShort: (_, w) => `${cap(w.complaint)} number சொல்லுங்க.`,
    readId: ({ spoken }) => `${spoken}. சரியா?`,
    idRetry: () => 'சரி, திரும்ப சொல்லுங்க.',
    idNotFound: () => 'அந்த number கிடைக்கல. Registered mobile number சொல்லுங்க.',
    askMobile: () => 'Registered mobile number சொல்லுங்க.',
    askMobileShort: () => 'Mobile number சொல்லுங்க.',
    mobileNotFound: () => 'அந்த mobile number கிடைக்கல. திரும்ப சொல்லுங்க.',
    askOtp: () => 'உங்க மொபைலுக்கு OTP அனுப்பிருக்கோம். அத சொல்லுங்க.',
    askOtpShort: () => 'OTP சொல்லுங்க.',
    otpWrong: () => 'OTP தப்பா இருக்கு. திரும்ப சொல்லுங்க.',
    pick: ({ n, list }) => `உங்களுக்கு ${n} இருக்கு: ${list}. எது?`,
    pickShort: () => 'எது வேணும்?',
    askLast4: () => 'பதிவு பண்ண மொபைல் நம்பரோட கடைசி நாலு நம்பர் சொல்லுங்க.',
    askLast4Short: () => 'மொபைலோட கடைசி நாலு நம்பர்?',
    mismatch: () => 'பொருந்தல. திரும்ப சொல்லுங்க.',
    refuse: () => 'Verification இல்லாம details சொல்ல முடியாது.',
    statusAssigned: ({ officer, date }) => `${officer} கிட்ட இருக்கு. கடைசி update ${date}-ல.`,
    statusReceived: ({ date }, w) => `${date}-ல பதிவு ஆச்சு. இன்னும் ${suf(w.officer, 'கிட்ட')} கொடுக்கல.`,
    resolvedHead: ({ date }, w) => `${date}-ல முடிஞ்சுருச்சு. ${w.officer} சொன்னது:`,
    nudgePending: ({ days }) => `${days} நாளா update இல்ல.`,
    nudgeSent: ({ time }) => `${time}-க்கு பொறுப்பான அதிகாரிகள்கிட்ட update கேட்டிருக்கேன்.`,
    awaitedNoDate: () => 'எப்போ வரும்னு என்னால சொல்ல முடியாது.',
    nudgedBefore: ({ when, time }) =>
      when === 'today'
        ? `இன்னைக்கு ${time}-க்கு அதிகாரிகள்கிட்ட update கேட்டாச்சு.`
        : 'நேத்து அதிகாரிகள்கிட்ட update கேட்டாச்சு.',
    nudgeFailed: () => 'அதிகாரிகள் queue-ஐ தொடர்பு கொள்ள முடியல, அதனால request போகல. இன்னும் எதுவும் கேட்கல.',
    resolvedNoNudge: ({ date }) => `${date}-ல முடிஞ்சதுன்னு பதிவாயிருக்கு. Reminder அனுப்ப வேண்டிய update எதுவும் இல்ல.`,
    anything: () => 'வேற ஏதாவது வேணுமா?',
    anythingShort: () => 'வேற ஏதாவது?',
    thanks: () => 'நேரம் ஒதுக்கினதுக்கு நன்றி. வணக்கம்.',
    who: ({ officer }) => `${officer} கிட்ட இருக்கு.`,
    whoNone: () => 'இன்னும் யார்கிட்டயும் கொடுக்கல.',
    when: () => 'தேதி இன்னும் கொடுக்கல. என்னால உறுதி சொல்ல முடியாது.',
    newComplaint: () => 'புது complaint-ஐ என்னால பதிவு பண்ண முடியாது. ஏற்கனவே பதிவான complaint பத்தி மட்டும் சொல்ல முடியும்.',
    clarify: () => 'Status, reminder, இல்ல வேற ஏதாவதா?',
    other: () => 'பதிவான complaint-ஓட status பத்தியும், support team-க்கு reminder அனுப்புறது பத்தியும் மட்டும் சொல்ல முடியும்.',
    backend: () => 'இப்போ status எடுக்க முடியல.',
    okay: () => 'சரி.',
    askWhat: () => 'என்ன தெரியணும்?',
    notOverdue: ({ date }) => `சமீபத்துல ${date}-ல update ஆச்சு. இப்போ reminder தேவையில்ல.`,
    updateHead: ({ type }) => `உங்க ${type} complaint-ல support team புது தகவல் கொடுத்திருக்காங்க:`,
    langSwitched: () => 'சரி, தமிழ்ல பேசலாம்.',
    restart: () => 'சரி, முதல்ல இருந்து ஆரம்பிக்கலாம்.',
    greet: () => 'வணக்கம்! உங்க complaint number சொல்லுங்க.',
    greetExtra: () => ['Hindi mein bhi bol sakte hain.', 'English is fine too.'],
    slowAck: () => 'மெதுவா சொல்றேன்.',
    // ---- phone-call flows ----
    obGreet: () => 'வணக்கம், மக்கள் குரல்ல இருந்து பேசுறேன். அரசு portal-ல பதிவான ஒரு புகார் பத்தி கூப்பிட்டேன்.',
    obRef: ({ type, spoken }, w) => `உங்க ${type} ${w.complaint}, ${spoken} பத்தி.`,
    obIdentity: () => 'அத பதிவு பண்ணவங்ககிட்டதான் பேசுறேனா?',
    obIdentityShort: () => 'பதிவு பண்ணவங்கதானா?',
    obWrongPerson: () => 'தொந்தரவுக்கு மன்னிக்கணும். மத்தவங்ககிட்ட எதுவும் சொல்ல முடியாது. வணக்கம்.',
    obAskLast4: () => 'பாதுகாப்புக்காக, பதிவு பண்ண மொபைல் நம்பரோட கடைசி நாலு நம்பர் சொல்லுங்க.',
    officialUpdateHead: ({ date }) => `அதிகாரிகள் ${date}-ல பதிவு பண்ண புது update:`,
    noNewUpdate: ({ date }) => `${date}-க்கு அப்புறம் அதிகாரிகள்கிட்ட இருந்து புது update எதுவும் வரல.`,
    noOfficialUpdate: () => 'அதிகாரிகள்கிட்ட இருந்து இன்னும் update எதுவும் வரல.',
    withinReview: ({ date }) => `உங்க complaint இன்னும் பரிசீலனை காலத்துலதான் இருக்கு. ${date}-ல இருந்து status கேட்கலாம்.`,
    canAddInfo: () => 'நீங்க சேர்க்க நினைக்கிறத இப்பவும் சொல்லலாம். அதிகாரிகளுக்காக பதிவு பண்ணிக்கிறேன்.',
    askAdd: () => 'அதிகாரிகளுக்கு ஏதாவது சேர்க்கணுமா, இல்ல என்கிட்ட ஏதாவது கேக்கணுமா?',
    askAddShort: () => 'ஏதாவது சேர்க்கணுமா, கேக்கணுமா?',
    stmtAsk: () => 'என்ன சேர்க்கணும்னு சொல்லுங்க.',
    stmtMore: () => 'எந்த இடம்னு, இல்ல அதிகாரிகளுக்கு உதவுற வேற விவரம் இருந்தா சொல்லுங்க.',
    stmtHeard: ({ text }) => `நான் புரிஞ்சுகிட்டது: “${text}”.`,
    stmtNote: () => 'இத உங்க சொந்த கூற்றா, அதிகாரிகள் பார்க்க பதிவு பண்றேன். இது அதிகாரப்பூர்வ update இல்ல.',
    stmtCorrect: () => 'சரியா?',
    stmtSaved: () => 'பதிவு பண்ணிட்டேன். அதிகாரிகள் பார்ப்பாங்க.',
    stmtRetry: () => 'சரி, திரும்ப சொல்லுங்க.',
    stmtDiscard: () => 'சரி, பதிவு பண்ணல.',
    completionHead: ({ date }) => `வேலை முடிஞ்சதுன்னு அதிகாரிகள் ${date}-ல பதிவு பண்ணிருக்காங்க. அவங்க குறிப்பு:`,
    resolutionAsk: () => 'பிரச்சனை உண்மையிலேயே சரியாயிடுச்சா?',
    resolutionAskShort: () => 'சரியாயிடுச்சா?',
    resolutionThanks: () => 'உறுதிப்படுத்தினதுக்கு நன்றி. புகார் தீர்ந்ததா பதிவு பண்றேன்.',
    unresolvedAsk: () => 'வருத்தமா இருக்கு. இன்னும் என்ன சரியாகலன்னு சொல்லுங்க. அதிகாரிகள்கிட்ட போகும், புகார் திறந்தே இருக்கும்.',
    unresolvedSaved: () => 'பதிவு பண்ணிட்டேன். புகார் திறந்தே இருக்கும், அதிகாரிகள் பார்ப்பாங்க.',
    leaveOpen: () => 'இப்போதைக்கு திறந்தே வைக்கிறேன். அதிகாரிகள் பின்தொடர்வாங்க.',
    closedLine: ({ date }) => `${date}-ல தீர்ந்ததா உறுதியாகி மூடியாச்சு.`,
  },
  hi: {
    noisy: () => 'बहुत शोर है। फ़ोन पास रखिए।',
    didnt: () => 'समझ नहीं आया। फिर से बोलिए।',
    threeDigits: () => 'तीन-तीन अंक बोलिए। पहले तीन?',
    nextThree: () => 'अगले तीन?',
    lastThree: () => 'आख़िरी तीन?',
    useKeypad: () => 'कीपैड दबाइए।',
    useButtons: () => 'बटन दबाइए।',
    tapMic: () => 'तैयार हों तो माइक दबाइए।',
    askId: (_, w) => `अपना ${w.complaint} नंबर बताइए।`,
    askIdShort: (_, w) => `${w.complaint} नंबर बताइए।`,
    readId: ({ spoken }) => `${spoken}. सही है?`,
    idRetry: () => 'ठीक है, फिर से बताइए।',
    idNotFound: () => 'यह नंबर नहीं मिला। अपना रजिस्टर्ड मोबाइल नंबर बताइए।',
    askMobile: () => 'अपना रजिस्टर्ड मोबाइल नंबर बताइए।',
    askMobileShort: () => 'रजिस्टर्ड मोबाइल नंबर?',
    mobileNotFound: () => 'यह मोबाइल नंबर नहीं मिला। फिर से बताइए।',
    askOtp: () => 'आपके फ़ोन पर OTP भेजा है। वह बताइए।',
    askOtpShort: () => 'OTP बताइए।',
    otpWrong: () => 'OTP गलत है। फिर से बताइए।',
    pick: ({ n, list }) => `आपकी ${n} हैं: ${list}। कौन सी?`,
    pickShort: () => 'कौन सी?',
    askLast4: () => 'रजिस्टर्ड मोबाइल के आख़िरी चार अंक बताइए।',
    askLast4Short: () => 'मोबाइल के आख़िरी चार अंक?',
    mismatch: () => 'मेल नहीं खाया। फिर से बताइए।',
    refuse: () => 'बिना वेरिफ़िकेशन के जानकारी नहीं दी जा सकती।',
    statusAssigned: ({ officer, date }) => `यह ${officer} के पास है। आख़िरी अपडेट ${date} को।`,
    statusReceived: ({ date }, w) => `${date} को दर्ज हुई। अभी किसी ${w.officer} को नहीं दी गई।`,
    resolvedHead: ({ date }, w) => `${date} को निपटा दी गई। ${w.officer} का नोट:`,
    nudgePending: ({ days }) => `${days} दिन से कोई अपडेट नहीं।`,
    nudgeSent: ({ time }) => `${time} बजे संबंधित अधिकारियों से अपडेट माँगा गया है।`,
    awaitedNoDate: () => 'कब आएगा, यह बताया नहीं जा सकता।',
    nudgedBefore: ({ when, time }) =>
      when === 'today'
        ? `आज ${time} बजे अधिकारियों से अपडेट माँगा जा चुका है।`
        : 'कल अधिकारियों से अपडेट माँगा जा चुका है।',
    nudgeFailed: () => 'अधिकारियों की कतार तक पहुँच नहीं हो पाई, इसलिए अनुरोध नहीं भेजा गया। अभी उनसे कुछ नहीं माँगा गया है।',
    resolvedNoNudge: ({ date }) => `${date} को निपटाई गई दर्ज है। रिमाइंडर भेजने लायक कोई अपडेट बाकी नहीं।`,
    anything: () => 'और कुछ चाहिए?',
    anythingShort: () => 'और कुछ?',
    thanks: () => 'समय देने के लिए धन्यवाद। नमस्ते।',
    who: ({ officer }) => `यह ${officer} के पास है।`,
    whoNone: () => 'अभी किसी अधिकारी को नहीं दी गई।',
    when: () => 'अभी कोई तारीख़ नहीं दी गई। वादा नहीं किया जा सकता।',
    newComplaint: () => 'यहाँ नई शिकायत दर्ज नहीं की जा सकती। केवल पहले से दर्ज शिकायत की जानकारी मिल सकती है।',
    clarify: () => 'स्थिति, रिमाइंडर, या कुछ और?',
    other: () => 'यहाँ दर्ज शिकायत की स्थिति और सहायता टीम को रिमाइंडर ही मिल सकते हैं।',
    backend: () => 'अभी स्थिति नहीं मिल पा रही।',
    okay: () => 'ठीक है।',
    askWhat: () => 'क्या जानना है?',
    notOverdue: ({ date }) => `हाल ही में ${date} को अपडेट हुआ था। अभी रिमाइंडर की ज़रूरत नहीं।`,
    updateHead: ({ type }) => `आपकी ${type} शिकायत पर सहायता टीम ने नई जानकारी दी है:`,
    langSwitched: () => 'ठीक है, हिंदी में बात करते हैं।',
    restart: () => 'ठीक है, फिर से शुरू करते हैं।',
    greet: () => 'नमस्ते! अपना complaint number बताइए।',
    greetExtra: () => ['Tamil-la pesalaam.', 'English is fine too.'],
    slowAck: () => 'धीरे बोल रहा हूँ।',
    // ---- phone-call flows ----
    obGreet: () => 'नमस्ते, यह मक्कल वॉइस की ओर से कॉल है। सरकारी पोर्टल पर दर्ज एक शिकायत के बारे में।',
    obRef: ({ type, spoken }, w) => `आपकी ${type} ${w.complaint}, ${spoken} के बारे में।`,
    obIdentity: () => 'क्या यह वही व्यक्ति हैं जिन्होंने इसे दर्ज किया था?',
    obIdentityShort: () => 'क्या आपने ही दर्ज की थी?',
    obWrongPerson: () => 'परेशानी के लिए क्षमा करें। किसी और को कोई जानकारी नहीं दी जा सकती। नमस्ते।',
    obAskLast4: () => 'सुरक्षा के लिए, रजिस्टर्ड मोबाइल के आख़िरी चार अंक बताइए।',
    officialUpdateHead: ({ date }) => `अधिकारियों ने ${date} को यह अपडेट दर्ज किया:`,
    noNewUpdate: ({ date }) => `${date} के बाद अधिकारियों की ओर से कोई नया अपडेट नहीं आया।`,
    noOfficialUpdate: () => 'अधिकारियों की ओर से अभी कोई अपडेट नहीं आया है।',
    withinReview: ({ date }) => `आपकी शिकायत अभी समीक्षा अवधि में है। ${date} से स्थिति पूछी जा सकेगी।`,
    canAddInfo: () => 'आप कुछ जोड़ना चाहें तो अभी भी बता सकते हैं। उसे अधिकारियों के लिए दर्ज कर लिया जाएगा।',
    askAdd: () => 'क्या अधिकारियों के लिए कुछ जोड़ना है, या कुछ पूछना है?',
    askAddShort: () => 'कुछ जोड़ना या पूछना है?',
    stmtAsk: () => 'क्या जोड़ना है, बताइए।',
    stmtMore: () => 'ठीक कौन सी जगह है, या अधिकारियों के काम की कोई और बात हो तो बताइए।',
    stmtHeard: ({ text }) => `मैंने यह समझा: “${text}”।`,
    stmtNote: () => 'इसे आपके अपने कथन के रूप में अधिकारियों की समीक्षा के लिए दर्ज किया जाएगा। यह कोई आधिकारिक अपडेट नहीं है।',
    stmtCorrect: () => 'क्या यह सही है?',
    stmtSaved: () => 'दर्ज कर लिया गया। अधिकारी इसे देखेंगे।',
    stmtRetry: () => 'ठीक है, फिर से बताइए।',
    stmtDiscard: () => 'ठीक है, दर्ज नहीं किया गया।',
    completionHead: ({ date }) => `अधिकारियों ने ${date} को काम पूरा होना दर्ज किया है। उनका नोट:`,
    resolutionAsk: () => 'क्या समस्या सच में हल हो गई है?',
    resolutionAskShort: () => 'क्या हल हो गई?',
    resolutionThanks: () => 'पुष्टि के लिए धन्यवाद। शिकायत को हल के रूप में दर्ज किया जाएगा।',
    unresolvedAsk: () => 'यह सुनकर खेद है। क्या हल नहीं हुआ, बताइए। यह अधिकारियों तक जाएगा और शिकायत खुली रहेगी।',
    unresolvedSaved: () => 'दर्ज कर लिया गया। शिकायत खुली रहेगी, अधिकारी इसे देखेंगे।',
    leaveOpen: () => 'अभी इसे खुला रखा जा रहा है। अधिकारी आगे देखेंगे।',
    closedLine: ({ date }) => `यह शिकायत ${date} को हल हुई पुष्ट की गई थी।`,
  },
}

function cap(s) {
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export const strings = (lang) => STR[lang] || STR.en

// Language to speak each extra greeting line in.
export const GREET_EXTRA_LANGS = {
  ta: ['hi', 'en'],
  hi: ['ta', 'en'],
  en: ['ta', 'hi'],
}

// Shell labels for the citizen screen.
export const UI = {
  en: {
    yes: 'Yes', no: 'No', repeat: 'Repeat', slowly: 'Slowly', keypad: 'Keypad', startAgain: 'Start again',
    retry: 'Retry', tapToTalk: 'Tap to talk', gettingReady: 'Getting ready…', listening: 'Listening…',
    speaking: 'Speaking… tap to interrupt', thinking: 'One moment…',
    id: 'Complaint', type: 'Type', filed: 'Filed', status: 'Status', lastUpdate: 'Last update', reminder: 'Support team nudge',
    noUpdate: 'No officer update yet', noReminder: 'Not nudged', reminderToday: 'Nudged today at {t}. Update awaited',
    reminderYesterday: 'Nudged yesterday. Update awaited', reminderOn: 'Nudged {d}. Update awaited',
    replied: 'The support team posted an update', ok: 'OK', back: '⌫', officerNote: 'Officer note',
    status_btn: 'Status', remind_btn: 'Nudge', other_btn: 'Something else',
    awaited: 'Update awaited', noNudgeNeeded: 'No nudge needed',
    cannotAccess: "Can't confirm this right now",
    cannotAccessBody: 'The records could not be reached, so nothing is shown. No status is being guessed.',
  },
  ta: {
    yes: 'ஆமா', no: 'இல்ல', repeat: 'மறுபடி', slowly: 'மெதுவா', keypad: 'கீபேட்', startAgain: 'மறுபடி ஆரம்பி',
    retry: 'மறுபடி முயற்சி', tapToTalk: 'பேச தட்டுங்க', gettingReady: 'தயாராகுது…', listening: 'கேட்டுட்டு இருக்கேன்…',
    speaking: 'பேசுறேன்… நிறுத்த தட்டுங்க', thinking: 'ஒரு நிமிஷம்…',
    id: 'Complaint', type: 'வகை', filed: 'பதிவு', status: 'நிலைமை', lastUpdate: 'கடைசி update', reminder: 'Support team reminder',
    noUpdate: 'இன்னும் update இல்ல', noReminder: 'அனுப்பல', reminderToday: 'இன்னைக்கு {t}-க்கு அனுப்பியாச்சு. Update வரல',
    reminderYesterday: 'நேத்து அனுப்பியாச்சு. Update வரல', reminderOn: '{d}-ல அனுப்பியாச்சு. Update வரல',
    replied: 'Support team update கொடுத்திருக்காங்க', ok: 'சரி', back: '⌫', officerNote: 'அதிகாரி குறிப்பு',
    status_btn: 'நிலைமை', remind_btn: 'Reminder', other_btn: 'வேற ஏதாவது',
    awaited: 'Update வரல', noNudgeNeeded: 'Reminder தேவையில்ல',
    cannotAccess: 'இப்போ உறுதி பண்ண முடியல',
    cannotAccessBody: 'Records கிடைக்கல, அதனால எதுவும் காட்டல. Status-ஐ ஊகிச்சு சொல்ல மாட்டோம்.',
  },
  hi: {
    yes: 'हाँ', no: 'नहीं', repeat: 'दोबारा', slowly: 'धीरे', keypad: 'कीपैड', startAgain: 'फिर से शुरू',
    retry: 'फिर कोशिश', tapToTalk: 'बोलने के लिए दबाएँ', gettingReady: 'तैयार हो रहा है…', listening: 'सुन रहा हूँ…',
    speaking: 'बोल रहा हूँ… रोकने के लिए दबाएँ', thinking: 'एक पल…',
    id: 'शिकायत', type: 'प्रकार', filed: 'दर्ज', status: 'स्थिति', lastUpdate: 'आख़िरी अपडेट', reminder: 'सहायता टीम को रिमाइंडर',
    noUpdate: 'अभी कोई अपडेट नहीं', noReminder: 'भेजा नहीं', reminderToday: 'आज {t} बजे भेजा। अपडेट बाकी',
    reminderYesterday: 'कल भेजा। अपडेट बाकी', reminderOn: '{d} को भेजा। अपडेट बाकी',
    replied: 'सहायता टीम ने अपडेट दिया', ok: 'ठीक', back: '⌫', officerNote: 'अधिकारी का नोट',
    status_btn: 'स्थिति', remind_btn: 'रिमाइंडर', other_btn: 'कुछ और',
    awaited: 'अपडेट बाकी', noNudgeNeeded: 'रिमाइंडर की ज़रूरत नहीं',
    cannotAccess: 'अभी पुष्टि नहीं हो पा रही',
    cannotAccessBody: 'रिकॉर्ड नहीं खुल पाए, इसलिए कुछ नहीं दिखाया जा रहा। स्थिति का अंदाज़ा नहीं लगाया जा रहा।',
  },
}

export const overdueDays = (c, now) => daysSince(c.lastUpdate || c.filed, now)
