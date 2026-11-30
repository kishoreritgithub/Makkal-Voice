// A SIMULATED phone call, launched from an official's grievance record. It runs in the browser
// (microphone + speakers) and is not connected to any phone network. The "citizen" is whoever
// speaks into the microphone (or types) during the demo.
import { useEffect, useRef, useState } from 'react'
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'
import { Banner } from '@astryxdesign/core/Banner'
import { VStack } from '@astryxdesign/core/VStack'
import { HStack } from '@astryxdesign/core/HStack'
import { Grid } from '@astryxdesign/core/Grid'
import { Section } from '@astryxdesign/core/Section'
import { Heading } from '@astryxdesign/core/Heading'
import { Text } from '@astryxdesign/core/Text'
import { Button } from '@astryxdesign/core/Button'
import { IconButton } from '@astryxdesign/core/IconButton'
import { Icon } from '@astryxdesign/core/Icon'
import { Token } from '@astryxdesign/core/Token'
import { Timer } from '@astryxdesign/core/Timer'
import { Switch } from '@astryxdesign/core/Switch'
import { Collapsible } from '@astryxdesign/core/Collapsible'
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl'
import {
  ChatComposer, ChatLayout, ChatMessage, ChatMessageBubble, ChatMessageList, ChatSystemMessage,
} from '@astryxdesign/core/Chat'
import { store } from '../lib/store.js'
import { createDialog } from '../lib/dialog.js'
import { remote } from '../lib/remote.js'
import * as voice from '../lib/voice.js'
import { LANGS, LANG_CODES, UI, TYPES } from '../lib/i18n.js'
import { windowAt } from '../lib/policy.js'
import { buildSummary, outcomeOf, OUTCOMES } from '../lib/callSummary.js'
import { OUTCOME_TOKEN } from '../lib/dashboardModel.js'
import Keypad from '../components/Keypad.jsx'
import PhoneIcon from '../components/PhoneIcon.jsx'

const NOTICES = {
  mic: 'The microphone is blocked or missing. You can still use the typed box, keypad and buttons.',
  unsupported: "Voice input isn't supported in this browser (use Chrome or Edge). Typing, keypad and buttons still work.",
  stt: 'The speech service failed. Tap the mic to try again, or type below.',
  error: 'Something went wrong. Please try again.',
}

export default function CallScreen({ complaintId, direction, onClose }) {
  const g = store.peekComplaint(complaintId)
  const dlgRef = useRef(null)
  if (!dlgRef.current) dlgRef.current = createDialog({ store, remote })
  const d = dlgRef.current

  // ringing (outbound) / idle (inbound) -> connected -> ended
  const [phase, setPhaseCall] = useState(direction === 'outbound' ? 'ringing' : 'idle')
  const [startedAt, setStartedAt] = useState(null)
  const [result, setResult] = useState(null)
  const [bubbles, setBubbles] = useState([])
  const [lang, setLang] = useState(direction === 'outbound' ? g.lang : 'ta')
  const [mic, setMic] = useState('idle') // idle | calibrating | listening | speaking | thinking
  const [level, setLevel] = useState(0)
  const [interim, setInterim] = useState('')
  const [ui, setUi] = useState(null)
  const [unavailable, setUnavailable] = useState(false)
  const [active, setActive] = useState(false)
  const [notice, setNotice] = useState(null)
  const [retry, setRetry] = useState(false)
  const [sound, setSound] = useState(true)
  const [keypadOpen, setKeypadOpen] = useState(false)
  const [flags, setFlags] = useState(store.getFlags())
  const [missingV, setMissingV] = useState(voice.missingVoices())

  const epoch = useRef(0)
  const speakCtl = useRef(null)
  const listenCtl = useRef(null)
  const micRef = useRef('idle')
  const activeRef = useRef(false)
  const soundRef = useRef(true)
  const flagsRef = useRef(flags)
  const idRef = useRef(0)
  const listenCount = useRef(0)
  const lastNoiseAt = useRef(0)
  const callRef = useRef(null) // the stored call record
  const startedAtRef = useRef(0)
  const endedRef = useRef(false)
  const bubblesRef = useRef([])

  const setMicBoth = (p) => { micRef.current = p; setMic(p) }
  const setActiveBoth = (v) => { activeRef.current = v; setActive(v) }
  soundRef.current = sound
  flagsRef.current = flags

  const addBubbles = (list) => {
    const next = list.map((x) => ({ ...x, id: ++idRef.current, at: Math.round((Date.now() - startedAtRef.current) / 1000) }))
    bubblesRef.current = [...bubblesRef.current, ...next]
    setBubbles(bubblesRef.current)
  }

  const stopAll = () => {
    epoch.current++
    speakCtl.current?.cancel()
    speakCtl.current = null
    listenCtl.current?.cancel()
    listenCtl.current = null
  }

  // ---- end the call: store the outcome, transcript and a summary built from recorded facts
  const finishCall = (forcedOutcome = null) => {
    if (endedRef.current || !callRef.current) return
    endedRef.current = true
    stopAll()
    setActiveBoth(false)
    const durationS = Math.round((Date.now() - startedAtRef.current) / 1000)
    const report = d.getReport()
    const outcome = forcedOutcome || outcomeOf(report)
    const summary = buildSummary({ direction, durationS, report, outcome })
    const transcript = bubblesRef.current.map(({ role, text, lang: l, original, at }) => ({ role, text, lang: l, original: original || undefined, at }))
    store.endCall(callRef.current.id, { outcome, durationS, transcript, summary })
    setMicBoth('idle')
    setPhaseCall('ended')
    setResult({ outcome, summary })
  }

  // ---- show a turn, speak it, then (if the mic session is on) listen for the answer
  const present = async (turn, { playSound = true } = {}) => {
    stopAll()
    const my = epoch.current
    addBubbles(turn.bubbles)
    setUi(turn.ui)
    setUnavailable(!!turn.unavailable)
    setLang(turn.lang)
    setRetry(!!turn.retry)
    setKeypadOpen(false)
    if (playSound && soundRef.current && turn.speak.length) {
      setMicBoth('speaking')
      const ctl = voice.speak(turn.speak, { rate: turn.rate ?? d.getRate() })
      speakCtl.current = ctl
      await ctl.promise
      if (epoch.current !== my) return
      speakCtl.current = null
    }
    setMicBoth('idle')
    // the AI hangs up after saying goodbye / refusing (a wrong number, failed verification, or done)
    if (turn.step === 'done' || turn.step === 'locked') {
      setTimeout(() => finishCall(), 900)
      return
    }
    if (turn.listen && activeRef.current) await listenOnce(my)
  }

  const voiceError = (e) => {
    setActiveBoth(false)
    setMicBoth('idle')
    setNotice(e === 'mic' ? 'mic' : e === 'unsupported' ? 'unsupported' : 'stt')
  }

  const listenOnce = async (my) => {
    listenCount.current++
    const ctl = voice.listen({
      lang: d.state.lang,
      forceNoise: flagsRef.current.forceNoise,
      onPhase: (p) => epoch.current === my && setMicBoth(p),
      onLevel: (db) => setLevel(Math.max(0, Math.min(1, (db + 70) / 50))),
      onInterim: (t) => setInterim(t),
      onNoisy: async () => {
        // measured every turn, but spoken at most once per 3 turns so a loud street isn't nagged at
        if (lastNoiseAt.current && listenCount.current - lastNoiseAt.current < 3) return
        lastNoiseAt.current = listenCount.current
        const n = d.noisyLine()
        addBubbles([{ role: 'bot', text: n.text, lang: n.lang }])
        if (soundRef.current) {
          setMicBoth('speaking')
          const c = voice.speak([n], { rate: d.getRate() })
          speakCtl.current = c
          await c.promise
          speakCtl.current = null
          setMicBoth('calibrating')
        }
      },
    })
    listenCtl.current = ctl
    const r = await ctl.promise
    if (epoch.current !== my) return
    listenCtl.current = null
    setLevel(0)
    setInterim('')
    setMicBoth('idle')
    if (r.aborted) return
    if (r.error) return voiceError(r.error)
    if (r.silence) return present(d.silence())
    if (r.text) return submit({ text: r.text, language: r.language, via: 'voice' })
  }

  const submit = async (input, label) => {
    if (endedRef.current) return
    stopAll()
    setMicBoth('thinking')
    setInterim('')
    addBubbles([{ role: 'user', text: label ?? input.text, via: input.via }])
    let turn
    try {
      turn = await d.hear(input)
    } catch (err) {
      console.error(err)
      setNotice('error')
      setMicBoth('idle')
      return
    }
    await present(turn)
  }

  // ---- connect: the citizen answers (outbound) or rings in (inbound)
  const connect = () => {
    if (callRef.current) return
    setNotice(null)
    startedAtRef.current = Date.now()
    setStartedAt(startedAtRef.current)
    callRef.current = store.startCall({ complaintId, direction, lang })
    setPhaseCall('connected')
    setActiveBoth(true) // a click is the user gesture that lets the mic and speech start
    const first = direction === 'outbound'
      ? d.startOutbound(complaintId, callRef.current.id)
      : d.start(lang, callRef.current.id)
    present(first)
  }

  // outbound, nobody picks up: one attempt is used; the next window is scheduled (or it escalates)
  const noAnswer = () => {
    if (callRef.current) return
    startedAtRef.current = Date.now()
    callRef.current = store.startCall({ complaintId, direction, lang })
    endedRef.current = true
    store.endCall(callRef.current.id, {
      outcome: 'no_answer', durationS: 0, transcript: [],
      summary: buildSummary({ direction, durationS: 0, report: { ...d.getReport(), lang }, outcome: 'no_answer' }),
    })
    setPhaseCall('ended')
    setResult({ outcome: 'no_answer', summary: 'The citizen did not answer. This attempt is recorded and the next call window is scheduled.' })
  }

  // ---- controls
  const onMic = async () => {
    setNotice(null)
    if (phase !== 'connected') return
    const p = micRef.current
    if (p === 'listening') return listenCtl.current?.stop()
    if (p === 'calibrating') { stopAll(); setMicBoth('idle'); return }
    setActiveBoth(true)
    stopAll() // also interrupts speech
    setMicBoth('idle')
    return listenOnce(epoch.current)
  }
  const onLang = (l) => {
    setLang(l)
    if (phase !== 'connected') return
    const t = d.setLanguage(l)
    if (t) present(t)
  }
  const answer = (v) => submit({ text: v, via: 'button' }, UI[lang][v])
  const pick = async (opt) => {
    stopAll()
    addBubbles([{ role: 'user', text: opt.label || UI[lang][`${opt.id}_btn`], via: 'button' }])
    setMicBoth('thinking')
    const t = await d.choose(opt.id)
    if (t) present(t)
    else setMicBoth('idle')
  }
  const onTyped = (text) => {
    const t = (text || '').trim()
    if (!t || phase !== 'connected') return
    submit({ text: t, via: 'typed' })
  }
  const onRetry = async () => {
    const t = await d.retry()
    if (t) present(t)
  }
  const toggleFlag = (name) => {
    const next = { ...flags, [name]: !flags[name] }
    setFlags(next)
    store.setFlag(name, next[name])
  }

  useEffect(() => {
    const unsub = store.subscribe(() => setFlags(store.getFlags()))
    const unsubV = voice.onMissingVoice(() => setMissingV(voice.missingVoices()))
    return () => {
      unsub()
      unsubV()
      finishCall('dropped') // closing the window mid-call ends it, and says so
      stopAll()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const L = UI[lang]
  const showKeypad = ui && ui.expect === 'digits' && (ui.keypad || keypadOpen)
  const win = windowAt()
  const micLabel = {
    idle: L.tapToTalk, calibrating: L.gettingReady, listening: L.listening, speaking: L.speaking, thinking: L.thinking,
  }[mic]
  const title = `${direction === 'outbound' ? 'Outbound follow-up' : 'Inbound call'} · ${complaintId}`
  const subtitle = `${TYPES[g.type].en} · citizen number ••••••${g.mobile.slice(-4)} · ${win ? `window ${win.label}` : 'outside call windows'}`

  // ---- the controls under the conversation while connected
  const dock = (
    <div className="mv-dock">
      {unavailable && <Banner status="error" container="card" title={L.cannotAccess} description={L.cannotAccessBody} />}

      {ui && showKeypad && <Keypad kind={ui.kind} labels={L} onSubmit={(text, display) => submit({ text, via: 'keypad' }, display)} />}
      {ui && ui.yesno && (
        <Grid columns={2} gap={2}>
          <Button size="lg" variant="primary" label={L.yes} onClick={() => answer('yes')} />
          <Button size="lg" label={L.no} onClick={() => answer('no')} />
        </Grid>
      )}
      {ui && ui.choices && (
        <VStack gap={2}>
          {ui.choices.map((o) => <Button key={o.id} size="lg" label={o.label || L[`${o.id}_btn`]} onClick={() => pick(o)} />)}
        </VStack>
      )}
      {retry && <Button size="lg" label={L.retry} onClick={onRetry} />}
      {ui && ui.demoOtp && <Text type="supporting" color="secondary" display="block">Demo OTP: <b>{ui.demoOtp}</b></Text>}

      <div className="mv-mic-row">
        <Button size="sm" variant="ghost" label={L.repeat} onClick={() => present(d.repeat())} />
        <div className="mv-mic-wrap">
          <IconButton
            icon={<Icon icon="microphone" />}
            size="lg"
            label={micLabel}
            variant={mic === 'listening' ? 'destructive' : mic === 'speaking' ? 'secondary' : 'primary'}
            className={`mv-mic mv-mic--${mic}${active ? ' mv-mic--on' : ''}`}
            style={{ '--lvl': level }}
            onClick={onMic}
          />
          <Text type="supporting" color="secondary">{micLabel}</Text>
        </div>
        <Button size="sm" variant="ghost" label={L.slowly} onClick={() => submit({ text: 'slowly', via: 'typed' }, L.slowly)} />
      </div>

      <HStack gap={2} vAlign="end">
        {ui && ui.expect === 'digits' && (
          <Button label="123" isDisabled={ui.keypad} variant={showKeypad ? 'primary' : 'secondary'} onClick={() => setKeypadOpen((v) => !v)} tooltip={L.keypad} />
        )}
        <div className="mv-fill">
          <ChatComposer onSubmit={onTyped} placeholder="No mic? Type what the citizen says…" density="compact" elevation="none" />
        </div>
      </HStack>

      <Collapsible defaultIsOpen={false} chevronPosition="start" trigger={<Text type="supporting" color="secondary">Demo controls (failure simulations)</Text>}>
        <VStack gap={2} padding={2}>
          <Switch label="Simulate a noisy room" value={!!flags.forceNoise} onChange={() => toggleFlag('forceNoise')} />
          <Switch label="Simulate a records outage" value={!!flags.backendDown} onChange={() => toggleFlag('backendDown')} />
          <Switch label="Simulate an officials-queue outage" value={!!flags.queueDown} onChange={() => toggleFlag('queueDown')} />
          <Switch label="Speak replies aloud" value={sound} onChange={() => setSound((v) => !v)} />
        </VStack>
      </Collapsible>
    </div>
  )

  const ended = (
    <Section variant="muted" padding={4}>
      <VStack gap={3}>
        <HStack gap={2} vAlign="center">
          <Heading level={3}>Call ended</Heading>
          {result && <Token color={OUTCOME_TOKEN[result.outcome]} label={OUTCOMES[result.outcome]} />}
        </HStack>
        <Text display="block">{result?.summary}</Text>
        <Text type="supporting" color="secondary" display="block">Saved to the grievance record: outcome, transcript, summary and audit entries.</Text>
        <Button variant="primary" label="Back to dashboard" onClick={onClose} />
      </VStack>
    </Section>
  )

  return (
    <Dialog isOpen onOpenChange={() => {}} purpose="required" width={640} maxHeight="94dvh">
      <DialogHeader
        title={title}
        subtitle={subtitle}
        endContent={
          <HStack gap={3} vAlign="center">
            {phase === 'connected' && startedAt && <Timer startTime={startedAt} type="large" weight="semibold" color="primary" />}
            {phase === 'connected' && <Button size="sm" variant="destructive" label="Hang up" onClick={() => finishCall()} />}
            {phase === 'ended' && <Text color="secondary">ended</Text>}
          </HStack>
        }
      />
      <Banner
        status="warning"
        title="Simulated call: not a real phone call"
        description="Runs in your browser with the microphone and speakers. Synthetic data."
      />
      <VStack paddingBlock={3}>
        <SegmentedControl label="Call language" value={lang} onChange={onLang} layout="fill" size="sm">
          {LANG_CODES.map((c) => <SegmentedControlItem key={c} value={c} label={LANGS[c].chip} />)}
        </SegmentedControl>
      </VStack>

      <div className="mv-call">
        <div className="mv-call-body">
          {(phase === 'ringing' || phase === 'idle') && (
            <VStack gap={4} align="center" className="mv-center">
              <Icon icon={PhoneIcon} size="lg" color="accent" />
              {phase === 'ringing' ? (
                <>
                  <Heading level={3}>Calling the registered number…</Heading>
                  <Text color="secondary" display="block">In this demo, you play the citizen. Choose what happens:</Text>
                  <HStack gap={2}>
                    <Button variant="primary" size="lg" label="Citizen answers" onClick={connect} />
                    <Button size="lg" label="No answer" onClick={noAnswer} />
                  </HStack>
                </>
              ) : (
                <>
                  <Heading level={3}>The citizen rings the designated number</Heading>
                  <Text color="secondary" display="block">You play the citizen. The AI answers and asks for the grievance reference.</Text>
                  <Button variant="primary" size="lg" label="Answer the call" onClick={connect} />
                </>
              )}
              <Button variant="ghost" label="Cancel" onClick={onClose} />
            </VStack>
          )}

          {(phase === 'connected' || phase === 'ended') && (
            <ChatLayout composer={phase === 'connected' ? dock : ended} density="compact">
              <ChatMessageList density="compact" gap={2}>
                {bubbles.map((b) => (
                  <ChatMessage key={b.id} sender={b.role === 'bot' ? 'assistant' : 'user'}>
                    <ChatMessageBubble
                      metadata={
                        b.original ? <Text type="supporting" color="secondary" lang={b.original.lang}>Officer's original text: {b.original.text}</Text>
                          : b.untranslated ? <Text type="supporting" color="secondary">Shown as written: no translation available in demo mode.</Text>
                            : undefined
                      }
                    >
                      <span lang={b.lang}>{b.text}</span>
                    </ChatMessageBubble>
                  </ChatMessage>
                ))}
                {interim && (
                  <ChatMessage sender="user"><ChatMessageBubble variant="ghost">{interim}…</ChatMessageBubble></ChatMessage>
                )}
                {notice && <ChatSystemMessage>{NOTICES[notice]}</ChatSystemMessage>}
                {missingV.length > 0 && (
                  <ChatSystemMessage>No {missingV.map((m) => LANGS[m].english).join(' / ')} voice on this device: captions only.</ChatSystemMessage>
                )}
                {phase === 'ended' && <ChatSystemMessage variant="divider">Call ended</ChatSystemMessage>}
              </ChatMessageList>
            </ChatLayout>
          )}
        </div>
      </div>
    </Dialog>
  )
}
