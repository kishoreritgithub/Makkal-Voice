// Client for the OPTIONAL server proxy (server/proxy.mjs). Keys never reach the browser.
// If the proxy is not running, every call quietly returns null and the app uses its offline
// paths: browser Web Speech API, rule-based intents, built-in translation glossary.
let probe = null

export function remoteInfo() {
  if (!probe) {
    probe = fetch('/api/health')
      .then((r) => (r.ok ? r.json() : {}))
      .catch(() => ({}))
      .then((j) => (j && typeof j === 'object' && 'sarvam' in j ? j : { sarvam: false, claude: false }))
  }
  return probe
}

async function post(path, body) {
  const info = await remoteInfo()
  if (!info.claude) return null
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) return null
  return res.json()
}

export const remote = {
  /** LLM intent label for an utterance the rules could not classify. Label only - never text. */
  async intent(text, lang) {
    const j = await post('/api/intent', { text, lang })
    return j && j.intent ? j.intent : null
  },
  /** LLM translation of an officer note. Used only when the built-in glossary has no entry. */
  async translate(text, from, to) {
    const j = await post('/api/translate', { text, from, to })
    return j && j.text ? j.text : null
  },
}
