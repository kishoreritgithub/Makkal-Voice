// Browser voice layer.
//   transcribe(audio) -> {text, language}   (Sarvam via the server proxy, when configured)
//   speak(text, language)                   (Sarvam TTS via proxy, else speechSynthesis)
// Fallback for both: the browser's Web Speech API. Nothing here knows about the dialog.
import { LANGS } from './i18n.js'
import { remoteInfo } from './remote.js'

const inBrowser = typeof window !== 'undefined'
// looked up at call time (not import time) so late-installed engines and test doubles work
const getSR = () => (inBrowser ? window.SpeechRecognition || window.webkitSpeechRecognition || null : null)

export const caps = {
  get stt() { return !!getSR() },
  tts: inBrowser && 'speechSynthesis' in window,
  recorder: inBrowser && typeof MediaRecorder !== 'undefined',
}
export const NOISY_DB = -35 // mean level over the 1 s calibration window, dBFS
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// ---------------------------------------------------------------- microphone + level
let stream = null
let ctx = null
let analyser = null
const off = { stt: false, tts: false } // remote paths that failed once this session

async function ensureMic() {
  if (stream && stream.getTracks().some((t) => t.readyState === 'live') && analyser) {
    if (ctx.state === 'suspended') await ctx.resume()
    return
  }
  stream = await navigator.mediaDevices.getUserMedia({
    // raw-ish signal so the noise measurement is honest
    audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: false },
  })
  ctx = ctx || new (window.AudioContext || window.webkitAudioContext)()
  if (ctx.state === 'suspended') await ctx.resume()
  analyser = ctx.createAnalyser()
  analyser.fftSize = 2048
  ctx.createMediaStreamSource(stream).connect(analyser)
}

function levelDb(buf) {
  analyser.getFloatTimeDomainData(buf)
  let sum = 0
  for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i]
  const ms = sum / buf.length
  return ms > 0 ? 10 * Math.log10(ms) : -120
}

async function measureAmbient(ms, onLevel, cancelled) {
  const buf = new Float32Array(analyser.fftSize)
  const end = performance.now() + ms
  let sum = 0
  let n = 0
  while (performance.now() < end && !cancelled()) {
    await sleep(50)
    const db = levelDb(buf)
    onLevel?.(db)
    sum += 10 ** (db / 10)
    n++
  }
  return n ? 10 * Math.log10(sum / n) : -120
}

// ---------------------------------------------------------------- listening
function webSpeechListen({ lang, onInterim, silenceMs, setCurrent }) {
  return new Promise((resolve) => {
    const SR = getSR()
    if (!SR) return resolve({ error: 'unsupported' })
    const rec = new SR()
    rec.lang = LANGS[lang].bcp
    rec.interimResults = true
    rec.continuous = false
    rec.maxAlternatives = 1
    let final = ''
    let interim = ''
    let done = false
    let heard = false
    const finish = (r) => {
      if (done) return
      done = true
      clearTimeout(timer)
      try { rec.abort() } catch { /* already stopped */ }
      resolve(r)
    }
    const timer = setTimeout(() => { if (!heard) finish({ silence: true }) }, silenceMs)
    rec.onspeechstart = () => { heard = true; clearTimeout(timer) }
    rec.onresult = (e) => {
      heard = true
      clearTimeout(timer)
      let i = ''
      for (let k = e.resultIndex; k < e.results.length; k++) {
        const r = e.results[k]
        if (r.isFinal) final += r[0].transcript
        else i += r[0].transcript
      }
      interim = i
      onInterim?.((final + i).trim())
    }
    rec.onerror = (e) => {
      if (e.error === 'no-speech') finish({ silence: true })
      else if (e.error === 'not-allowed' || e.error === 'service-not-allowed') finish({ error: 'mic' })
      else if (e.error === 'aborted') finish({ aborted: true })
      else finish({ error: e.error || 'stt' })
    }
    rec.onend = () => {
      const text = (final || interim).trim()
      finish(text ? { text, language: null } : { silence: true })
    }
    setCurrent({
      stop: () => { try { rec.stop() } catch { finish({ silence: true }) } },
      cancel: () => finish({ aborted: true }),
    })
    try { rec.start() } catch { finish({ error: 'stt' }) }
  })
}

function sarvamListen({ onLevel, silenceMs, ambientDb, setCurrent }) {
  return new Promise((resolve) => {
    const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'].find((m) => MediaRecorder.isTypeSupported(m))
    const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined)
    const chunks = []
    const buf = new Float32Array(analyser.fftSize)
    const threshold = Math.max(ambientDb + 10, -45)
    const startedAt = performance.now()
    let spoke = false
    let lastVoice = 0
    let cancelled = false
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data) }
    rec.onstop = async () => {
      clearInterval(tick)
      if (cancelled) return resolve({ aborted: true })
      if (!spoke) return resolve({ silence: true })
      try {
        const fd = new FormData()
        fd.append('file', new Blob(chunks, { type: rec.mimeType }), 'speech.webm')
        const res = await fetch('/api/stt', { method: 'POST', body: fd })
        if (!res.ok) throw new Error(`stt ${res.status}`)
        const j = await res.json()
        resolve(j.text ? { text: j.text, language: j.language || null } : { silence: true })
      } catch {
        resolve({ error: 'stt' })
      }
    }
    const tick = setInterval(() => {
      const db = levelDb(buf)
      onLevel?.(db)
      const now = performance.now()
      if (db > threshold) { spoke = true; lastVoice = now }
      const stop = (!spoke && now - startedAt > silenceMs) || (spoke && now - lastVoice > 1200) || now - startedAt > 15000
      if (stop && rec.state !== 'inactive') rec.stop()
    }, 50)
    setCurrent({
      stop: () => { if (rec.state !== 'inactive') rec.stop() },
      cancel: () => { cancelled = true; if (rec.state !== 'inactive') rec.stop() },
    })
    rec.start()
  })
}

/**
 * Listen for one utterance. Phases: calibrating (1 s ambient measurement) -> listening.
 * Resolves {text, language} | {silence} | {aborted} | {error: 'mic'|'unsupported'|'stt'|...}.
 */
export function listen({ lang, onPhase, onLevel, onInterim, onNoisy, forceNoise = false, silenceMs = 6000 }) {
  let cancelled = false
  let current = null
  const setCurrent = (c) => { current = c }
  const promise = (async () => {
    try {
      await ensureMic()
    } catch {
      return { error: 'mic' }
    }
    onPhase?.('calibrating')
    const ambientDb = await measureAmbient(1000, onLevel, () => cancelled)
    if (cancelled) return { aborted: true }
    if (forceNoise || ambientDb > NOISY_DB) {
      await onNoisy?.(ambientDb)
      if (cancelled) return { aborted: true }
    }
    onPhase?.('listening')
    const info = await remoteInfo()
    if (info.sarvam && caps.recorder && !off.stt) {
      const r = await sarvamListen({ onLevel, silenceMs, ambientDb, setCurrent })
      if (r.error !== 'stt') return r
      off.stt = true // proxy/cloud failed: drop to the browser engine for the rest of the session
      if (cancelled) return { aborted: true }
    }
    if (!getSR()) return { error: 'unsupported' }
    return webSpeechListen({ lang, onInterim, silenceMs, setCurrent })
  })()
  return {
    promise,
    stop: () => (current ? current.stop() : (cancelled = true)),
    cancel: () => { cancelled = true; current?.cancel() },
  }
}

// ---------------------------------------------------------------- speaking
const missing = new Set()
const missingListeners = new Set()
export const missingVoices = () => [...missing]
export function onMissingVoice(fn) {
  missingListeners.add(fn)
  return () => missingListeners.delete(fn)
}

let voicesReady = null
function loadVoices() {
  if (!caps.tts) return Promise.resolve([])
  if (!voicesReady) {
    voicesReady = new Promise((resolve) => {
      const have = window.speechSynthesis.getVoices()
      if (have.length) return resolve(have)
      const done = () => resolve(window.speechSynthesis.getVoices())
      window.speechSynthesis.addEventListener('voiceschanged', done, { once: true })
      setTimeout(done, 800)
    })
  }
  return voicesReady
}
async function pickVoice(lang) {
  const voices = await loadVoices()
  const want = LANGS[lang].bcp.toLowerCase()
  const norm = (v) => v.lang.replace('_', '-').toLowerCase()
  return voices.find((v) => norm(v) === want) || voices.find((v) => norm(v).startsWith(lang)) || null
}

const clean = (t) => (t || '').replace(/[“”"]/g, '').replace(/\s+/g, ' ').trim()

function speakLocal(text, lang, rate, hold) {
  return new Promise(async (resolve) => {
    if (!caps.tts || hold.cancelled) return resolve()
    const voice = await pickVoice(lang)
    if (hold.cancelled) return resolve()
    if (!voice && lang !== 'en') {
      // no installed voice: captions still carry the message
      if (!missing.has(lang)) { missing.add(lang); missingListeners.forEach((f) => f()) }
      return resolve()
    }
    const u = new SpeechSynthesisUtterance(text)
    u.lang = LANGS[lang].bcp
    if (voice) u.voice = voice
    u.rate = rate
    const timer = setTimeout(() => done(), Math.max(4000, text.length * 160)) // Chrome sometimes never fires onend
    const done = () => { clearTimeout(timer); hold.settle = null; resolve() }
    hold.settle = done
    u.onend = done
    u.onerror = done
    window.speechSynthesis.speak(u)
  })
}

async function playRemote(text, lang, rate, hold) {
  const res = await fetch('/api/tts', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text, lang, pace: rate }),
  })
  if (!res.ok) throw new Error(`tts ${res.status}`)
  const { audio } = await res.json()
  if (!audio) throw new Error('tts empty')
  if (hold.cancelled) return
  const el = new Audio(`data:audio/wav;base64,${audio}`)
  hold.audio = el
  await new Promise((resolve, reject) => {
    hold.settle = resolve
    el.onended = resolve
    el.onerror = () => reject(new Error('audio'))
    el.play().catch(reject)
  })
  hold.settle = null
}

/** segments: [{text, lang}] spoken in order at `rate` (0.9 normal, 0.7 slow). */
export function speak(segments, { rate = 0.9 } = {}) {
  const hold = { cancelled: false, settle: null, audio: null }
  const promise = (async () => {
    const info = await remoteInfo()
    for (const seg of segments) {
      if (hold.cancelled) break
      const text = clean(seg.text)
      if (!text) continue
      if (info.sarvam && !off.tts) {
        try {
          await playRemote(text, seg.lang, rate, hold)
          continue
        } catch {
          if (hold.cancelled) break
          off.tts = true
        }
      }
      await speakLocal(text, seg.lang, rate, hold)
    }
  })()
  return {
    promise,
    cancel() {
      hold.cancelled = true
      try { if (caps.tts) window.speechSynthesis.cancel() } catch { /* ignore */ }
      if (hold.audio) hold.audio.pause()
      hold.settle?.()
    },
  }
}
