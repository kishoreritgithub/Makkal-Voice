// Officials' dashboard. Frame: a header region (title, voice commands, service status), a start panel
// with the grievance queue, and the selected grievance in the content region.
import { useEffect, useRef, useState } from 'react'
import { Layout, LayoutContent, LayoutHeader, LayoutPanel } from '@astryxdesign/core/Layout'
import { VStack } from '@astryxdesign/core/VStack'
import { HStack } from '@astryxdesign/core/HStack'
import { Heading } from '@astryxdesign/core/Heading'
import { Text } from '@astryxdesign/core/Text'
import { Button } from '@astryxdesign/core/Button'
import { IconButton } from '@astryxdesign/core/IconButton'
import { Icon } from '@astryxdesign/core/Icon'
import { TextInput } from '@astryxdesign/core/TextInput'
import { Token } from '@astryxdesign/core/Token'
import { Badge } from '@astryxdesign/core/Badge'
import { Divider } from '@astryxdesign/core/Divider'
import { StatusDot } from '@astryxdesign/core/StatusDot'
import { List, ListItem } from '@astryxdesign/core/List'
import { Collapsible } from '@astryxdesign/core/Collapsible'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { store } from '../lib/store.js'
import { LANGS, TYPES, fmtDate } from '../lib/i18n.js'
import { addWorkingDays, isUpdatePending, nextWorkingDay, windowById, withinReviewPeriod } from '../lib/policy.js'
import { daysSince } from '../lib/clock.js'
import { COMMAND_HELP, parseOfficialCommand } from '../lib/officialVoice.js'
import { remoteInfo } from '../lib/remote.js'
import * as voice from '../lib/voice.js'
import {
  FILTERS, OFFICIAL, STATUS_DOT, STATUS_SHORT, TODAY, dueFollowUp, filterCounts, matches, pendingStatements,
} from '../lib/dashboardModel.js'
import DemoBanner from '../components/DemoBanner.jsx'
import PhoneIcon from '../components/PhoneIcon.jsx'
import ConfirmDialog from '../components/ConfirmDialog.jsx'
import Detail from './Detail.jsx'
import Overview from './Overview.jsx'
import CallScreen from './CallScreen.jsx'

// ------------------------------------------------------------------ official voice bar
function VoiceBar({ onCommand }) {
  const [phase, setPhase] = useState('idle')
  const [heard, setHeard] = useState('')
  const [msg, setMsg] = useState(null)
  const [typed, setTyped] = useState('')
  const ctl = useRef(null)

  const run = (text) => {
    setHeard(text)
    setMsg(onCommand(parseOfficialCommand(text), text))
  }
  const listen = async () => {
    if (phase === 'listening' || phase === 'calibrating') { ctl.current?.stop(); return }
    setMsg(null)
    ctl.current = voice.listen({ lang: 'en', onPhase: setPhase, onInterim: setHeard, silenceMs: 8000 })
    const r = await ctl.current.promise
    setPhase('idle')
    if (r.error) setMsg({ tone: 'warn', text: r.error === 'mic' ? 'The microphone is blocked or missing: type the command instead.' : 'Voice input is not available here: type the command instead.' })
    else if (r.silence) setMsg({ tone: 'muted', text: 'I did not hear a command.' })
    else if (r.text) run(r.text)
  }
  const label = { idle: 'Speak a command', calibrating: 'Getting ready…', listening: 'Listening… tap to stop' }[phase] || 'Speak a command'

  return (
    <VStack gap={2}>
      <form
        onSubmit={(e) => { e.preventDefault(); if (typed.trim()) { run(typed.trim()); setTyped('') } }}
      >
        <HStack gap={2} vAlign="end">
          <IconButton icon={<Icon icon="microphone" />} label={label} tooltip={label} variant={phase === 'idle' ? 'primary' : 'destructive'} onClick={listen} />
          <div className="mv-fill">
            <TextInput
              label="Voice command (typed)"
              isLabelHidden
              value={typed}
              onChange={setTyped}
              placeholder={heard ? `Heard: “${heard}”` : 'Say or type: “Find grievance 04817”'}
            />
          </div>
          <Button type="submit" label="Run" isDisabled={!typed.trim()} />
        </HStack>
      </form>
      {msg && (
        <HStack gap={1} vAlign="center" role="status">
          <Icon icon={msg.tone === 'warn' ? 'warning' : msg.tone === 'muted' ? 'info' : 'check'} color={msg.tone === 'warn' ? 'warning' : msg.tone === 'muted' ? 'secondary' : 'success'} size="sm" />
          <Text type="supporting">{msg.text}</Text>
        </HStack>
      )}
      <Collapsible defaultIsOpen={false} chevronPosition="start" trigger={<Text type="supporting" color="secondary">Voice commands you can say</Text>}>
        <VStack gap={1} padding={2}>
          {COMMAND_HELP.map((h) => <Text key={h} type="supporting" display="block">{h}</Text>)}
          <Text type="supporting" color="secondary" display="block">Reading and searching run immediately. Anything that changes a record asks you to confirm first.</Text>
        </VStack>
      </Collapsible>
    </VStack>
  )
}

// ------------------------------------------------------------------ navy sidebar (team's Bolt design)
// The navigation items are the queue filters that exist in this prototype; nothing links to a page
// that is not built.
const NAV_ICON_PATHS = {
  dashboard: ['M4 4h7v7H4z', 'M13 4h7v7h-7z', 'M4 13h7v7H4z', 'M13 13h7v7h-7z'],
  all: ['M4 6h16', 'M4 12h16', 'M4 18h10'],
  due: ['M12 4a8 8 0 100 16 8 8 0 000-16z', 'M12 8v4l3 2'],
  review: ['M9 3h6v3H9z', 'M7 5H5v16h14V5h-2', 'M9 14l2 2 4-4'],
  confirm: ['M10 11a4 4 0 100-8 4 4 0 000 8z', 'M3 21v-1a6 6 0 016-6h2', 'M15 18l2 2 4-4'],
  overdue: ['M10.3 3.9L2.4 18a2 2 0 001.7 3h15.8a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z', 'M12 9v4', 'M12 17h.01'],
}
function NavIcon({ name }) {
  return (
    <svg className="mv-nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {(NAV_ICON_PATHS[name] || NAV_ICON_PATHS.all).map((d) => <path key={d} d={d} />)}
    </svg>
  )
}

function Sidebar({ view, onOverview, filter, onFilter, counts, mode, onMode, onReset, onSignOut }) {
  return (
    <nav className="mv-side" aria-label="Main navigation">
      <div className="mv-brand">
        <span className="mv-logo"><PhoneIcon width="20" height="20" /></span>
        <span className="mv-brand-text">
          <b>Makkal Voice</b>
          <small>Grievance Follow-Up</small>
        </span>
      </div>

      <p className="mv-side-label">Overview</p>
      <ul className="mv-nav">
        <li>
          <button
            type="button"
            className={`mv-nav-item${view === 'overview' ? ' is-active' : ''}`}
            aria-current={view === 'overview' ? 'page' : undefined}
            onClick={onOverview}
          >
            <span className="mv-nav-label"><NavIcon name="dashboard" /><span>Dashboard</span></span>
          </button>
        </li>
      </ul>

      <p className="mv-side-label">Grievance management</p>
      <ul className="mv-nav">
        {FILTERS.map((f) => (
          <li key={f.value}>
            <button
              type="button"
              className={`mv-nav-item${view === 'work' && filter === f.value ? ' is-active' : ''}`}
              aria-current={view === 'work' && filter === f.value ? 'page' : undefined}
              onClick={() => onFilter(f.value)}
            >
              <span className="mv-nav-label"><NavIcon name={f.value} /><span>{f.label}</span></span>
              <span className="mv-nav-count">{counts[f.value]}</span>
            </button>
          </li>
        ))}
      </ul>

      <div className="mv-side-foot">
        <div className="mv-user">
          <span className="mv-avatar" aria-hidden="true">DO</span>
          <span className="mv-brand-text">
            <b>{OFFICIAL}</b>
            <small>Department Official · synthetic</small>
          </span>
        </div>
        <div className="mv-side-actions">
          <button type="button" className="mv-side-btn" onClick={() => onMode(mode === 'dark' ? 'light' : 'dark')}>
            {mode === 'dark' ? 'Light mode' : 'Dark mode'}
          </button>
          <button type="button" className="mv-side-btn" onClick={onReset}>Reset demo data</button>
          <button type="button" className="mv-side-btn" onClick={onSignOut}>Sign out</button>
        </div>
      </div>
    </nav>
  )
}

// true on large screens (the root text size steps up there, so the queue panel needs more room)
function useWide(px = 1200) {
  const [wide, setWide] = useState(() => typeof window !== 'undefined' && window.innerWidth >= px)
  useEffect(() => {
    const on = () => setWide(window.innerWidth >= px)
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [px])
  return wide
}

// ------------------------------------------------------------------ page
export default function Dashboard({ mode = 'light', onMode = () => {}, onSignOut = () => {} }) {
  const wide = useWide()
  const [, setTick] = useState(0)
  useEffect(() => store.subscribe(() => setTick((x) => x + 1)), [])
  const st = store.getState()
  const [filter, setFilter] = useState('all')
  const [view, setView] = useState('overview') // 'overview' dashboard | 'work' queue + grievance
  const [selId, setSelId] = useState(st.complaints[0].id)
  const [call, setCall] = useState(null)
  const [pending, setPending] = useState(null)
  const [dictation, setDictation] = useState(0)
  const [services, setServices] = useState(null)
  useEffect(() => { remoteInfo().then(setServices) }, [])

  const list = st.complaints.filter((c) => matches(filter, c, st))
  const counts = filterCounts(st)
  const sel = st.complaints.find((c) => c.id === selId) || st.complaints[0]
  const ask = (p) => setPending(p)
  const startCall = (id, direction) => setCall({ complaintId: id, direction })

  // voice commands: read/search/navigate run now; anything that saves goes through ConfirmDialog
  const onCommand = (cmd, raw) => {
    const byId = (id) => st.complaints.find((c) => c.id === id)
    switch (cmd.type) {
      case 'find': {
        const c = byId(cmd.id)
        if (!c) return { tone: 'warn', text: `I found no grievance ${cmd.id}.` }
        setFilter('all'); setSelId(c.id); setView('work')
        return { tone: 'ok', text: `Opened ${c.id} (${TYPES[c.type].en}). Opening is read-only; nothing was changed.` }
      }
      case 'filter': {
        setFilter(cmd.filter); setView('work')
        const n = st.complaints.filter((c) => matches(cmd.filter, c, st)).length
        return { tone: 'ok', text: `Showing “${FILTERS.find((f) => f.value === cmd.filter).label}”: ${n} grievance${n === 1 ? '' : 's'}.` }
      }
      case 'call': {
        const c = byId(cmd.id) || sel
        setSelId(c.id); setView('work')
        startCall(c.id, 'outbound')
        return { tone: 'ok', text: `Starting a simulated follow-up call for ${c.id}.` }
      }
      case 'schedule': {
        const c = byId(cmd.id) || sel
        setSelId(c.id); setView('work')
        const date = cmd.when === 'today' ? TODAY : cmd.when === 'next_week' ? addWorkingDays(TODAY, 5) : nextWorkingDay(TODAY)
        ask({
          title: 'Schedule this follow-up?',
          lines: [{ text: `Grievance ${c.id} · ${TYPES[c.type].en}` }, { text: `${fmtDate(date, 'en')}, ${windowById(1).label}`, quote: true }],
          confirmLabel: 'Schedule follow-up',
          onConfirm: () => store.scheduleFollowUp({ complaintId: c.id, date, windowId: 1, by: OFFICIAL }),
        })
        return { tone: 'warn', text: 'I have not scheduled anything yet. Confirm the box on screen to save it.' }
      }
      case 'dictate':
        setDictation((n) => n + 1); setView('work')
        return { tone: 'ok', text: `Dictating into the update box for ${sel.id}. It is only a draft until you review and confirm.` }
      case 'confirm':
        if (!pending) return { tone: 'muted', text: 'There is nothing waiting for confirmation.' }
        pending.onConfirm(); setPending(null)
        return { tone: 'ok', text: 'Confirmed and saved. It is in the audit trail.' }
      case 'cancel':
        if (!pending) return { tone: 'muted', text: 'There is nothing to cancel.' }
        setPending(null)
        return { tone: 'ok', text: 'Cancelled. Nothing was saved.' }
      default:
        return { tone: 'warn', text: `I did not understand “${raw}”. Nothing was changed. Open “Voice commands you can say” to see what I understand.` }
    }
  }

  const pendingReviews = st.statements.filter((s) => s.review === 'pending').length
  // top bar (team's design): search/command box, notifications, role, signed-in official
  const topbar = (
    <header className="mv-topbar">
      <div className="mv-voice mv-top-search"><VoiceBar onCommand={onCommand} /></div>
      <div className="mv-top-right">
        {/* a missing key is a normal fallback, not a warning: neutral when unset, green when configured */}
        <Token size="sm" color={services?.sarvam ? 'green' : 'gray'} label={`Speech: ${services == null ? '…' : services.sarvam ? 'Sarvam' : 'key not set → browser'}`} />
        <Token size="sm" color={services?.claude ? 'green' : 'gray'} label={`AI: ${services == null ? '…' : services.claude ? 'Claude' : 'key not set → rules'}`} />
        <button
          type="button"
          className="mv-bell"
          aria-label={`${pendingReviews} citizen statement${pendingReviews === 1 ? '' : 's'} waiting for review`}
          title="Citizen statements waiting for review"
          onClick={() => { setFilter('review'); setView('work') }}
        >
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M6 9a6 6 0 1112 0c0 5 2 6 2 6H4s2-1 2-6" /><path d="M10 19a2 2 0 004 0" />
          </svg>
          {pendingReviews > 0 && <span className="mv-bell-count">{pendingReviews}</span>}
        </button>
        <span className="mv-role">Department Official</span>
        <span className="mv-me">
          <span className="mv-avatar is-navy" aria-hidden="true">DO</span>
          <span className="mv-brand-text"><b>{OFFICIAL}</b><small>Department Official</small></span>
        </span>
      </div>
    </header>
  )

  const queue = (
    <LayoutPanel width={wide ? 410 : 340} hasDivider padding={0}>
      <VStack gap={0}>
        <div className="mv-queue-head">
          <VStack gap={3}>
            <HStack justify="between" vAlign="center">
              <Heading level={2}>{FILTERS.find((f) => f.value === filter)?.label || 'Grievances'}</Heading>
              <Badge label={list.length} />
            </HStack>
          </VStack>
        </div>
        <Divider />
        {list.length ? (
          <List hasDividers density="spacious">
            {list.map((c) => {
              const ps = pendingStatements(st, c.id).length
              return (
                <ListItem
                  key={c.id}
                  isSelected={sel.id === c.id}
                  onClick={() => setSelId(c.id)}
                  startContent={<StatusDot variant={STATUS_DOT[c.status]} label={STATUS_SHORT[c.status]} />}
                  label={<Text weight="semibold">{c.id}</Text>}
                  endContent={<Text type="supporting" color="secondary">{STATUS_SHORT[c.status]}</Text>}
                  description={
                    <VStack gap={1}>
                      <Text type="supporting" color="secondary">
                        {TYPES[c.type].en} · <span lang={c.lang}>{LANGS[c.lang].chip}</span> · filed {fmtDate(c.filed, 'en')}
                      </Text>
                      <div className="mv-row-flags">
                        {dueFollowUp(c) && <Token size="sm" color="blue" label="Follow-up due" />}
                        {ps > 0 && <Token size="sm" color="orange" label={`${ps} to review`} />}
                        {isUpdatePending(c) && <Token size="sm" color="yellow" label={`Update awaited · ${daysSince(c.lastUpdate || c.filed)}d`} />}
                        {c.status === 'awaiting_confirmation' && <Token size="sm" color="purple" label="Citizen to confirm" />}
                        {withinReviewPeriod(c) && <Token size="sm" color="gray" label="Review period" />}
                      </div>
                    </VStack>
                  }
                />
              )
            })}
          </List>
        ) : (
          <EmptyState isCompact title="Nothing matches" description="Choose another filter to see more grievances." />
        )}
      </VStack>
    </LayoutPanel>
  )

  return (
    <div className="mv-root">
      <DemoBanner />
      <div className="mv-shell">
        <Sidebar
          view={view}
          onOverview={() => setView('overview')}
          filter={filter}
          onFilter={(v) => { setFilter(v); setView('work') }}
          counts={counts}
          mode={mode}
          onMode={onMode}
          onReset={() => { store.reset(); setSelId(store.getState().complaints[0].id) }}
          onSignOut={onSignOut}
        />
        <div className="mv-main">
          {topbar}
          <div className="mv-frame">
            {view === 'overview' ? (
              <div className="mv-page-scroll">
                <Overview
                  st={st}
                  counts={counts}
                  onOpen={(id) => { setFilter('all'); setSelId(id); setView('work') }}
                  onFilter={(v) => { setFilter(v); setView('work') }}
                />
              </div>
            ) : (
              <Layout
                start={queue}
                content={
                  <LayoutContent padding={0}>
                    {/* a readable column on wide screens instead of text stretched across 1900 px */}
                    <div className="mv-detail"><Detail c={sel} st={st} ask={ask} startCall={startCall} dictationSignal={dictation} /></div>
                  </LayoutContent>
                }
              />
            )}
          </div>
        </div>
      </div>
      {pending && <ConfirmDialog {...pending} onCancel={() => setPending(null)} onConfirm={() => { pending.onConfirm(); setPending(null) }} />}
      {call && <CallScreen key={`${call.complaintId}-${call.direction}`} {...call} onClose={() => setCall(null)} />}
    </div>
  )
}
