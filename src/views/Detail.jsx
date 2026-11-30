// One grievance, with its records kept in SEPARATE places: the official record, the citizen's own
// statements, calls/follow-ups, and the audit trail.
import { useEffect, useRef, useState } from 'react'
import { VStack } from '@astryxdesign/core/VStack'
import { HStack } from '@astryxdesign/core/HStack'
import { Grid } from '@astryxdesign/core/Grid'
import { Section } from '@astryxdesign/core/Section'
import { Heading } from '@astryxdesign/core/Heading'
import { Text } from '@astryxdesign/core/Text'
import { Button } from '@astryxdesign/core/Button'
import { Token } from '@astryxdesign/core/Token'
import { Badge } from '@astryxdesign/core/Badge'
import { Banner } from '@astryxdesign/core/Banner'
import { Divider } from '@astryxdesign/core/Divider'
import { Icon } from '@astryxdesign/core/Icon'
import { StatusDot } from '@astryxdesign/core/StatusDot'
import { TextArea } from '@astryxdesign/core/TextArea'
import { TextInput } from '@astryxdesign/core/TextInput'
import { Selector } from '@astryxdesign/core/Selector'
import { List, ListItem } from '@astryxdesign/core/List'
import { Tab, TabList } from '@astryxdesign/core/TabList'
import { Collapsible } from '@astryxdesign/core/Collapsible'
import { MetadataList, MetadataListItem } from '@astryxdesign/core/MetadataList'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { useToast } from '@astryxdesign/core/Toast'
import { store, demoPortalLink } from '../lib/store.js'
import { DESIGNATIONS, LANGS, STATUS_LABEL, TYPES, fmtDate } from '../lib/i18n.js'
import { DEPARTMENT, addWorkingDays, eligibleOn, nextWorkingDay, windowById, withinReviewPeriod } from '../lib/policy.js'
import { QUICK_PHRASES, glossaryLookup, scriptLang } from '../lib/translate.js'
import { OUTCOMES } from '../lib/callSummary.js'
import * as voice from '../lib/voice.js'
import PhoneIcon from '../components/PhoneIcon.jsx'
import {
  FOLLOWUP_TOKEN, KIND_TOKEN, OFFICIAL, OUTCOME_TOKEN, STATUS_DOT, STATUS_TOKEN, TODAY, when,
} from '../lib/dashboardModel.js'

// ------------------------------------------------------------------ official record: publish form
function PublishForm({ c, ask, dictationSignal }) {
  const toast = useToast()
  const [text, setText] = useState('')
  const [assign, setAssign] = useState('none')
  const [dictLang, setDictLang] = useState('en')
  const [dict, setDict] = useState({ phase: 'idle', msg: null })
  const ctl = useRef(null)
  const needsAssign = !c.assignedTo
  const target = c.lang
  const srcLang = text ? scriptLang(text) : 'en'
  const preview = text && srcLang !== target ? glossaryLookup(text, target) : null

  const dictate = async () => {
    if (dict.phase === 'listening' || dict.phase === 'calibrating') { ctl.current?.stop(); return }
    setDict({ phase: 'calibrating', msg: null })
    ctl.current = voice.listen({ lang: dictLang, onPhase: (p) => setDict((d) => ({ ...d, phase: p })), silenceMs: 8000 })
    const r = await ctl.current.promise
    if (r.error) setDict({ phase: 'idle', msg: 'The microphone is not available: type the note instead.' })
    else if (r.silence) setDict({ phase: 'idle', msg: 'I did not hear anything.' })
    else if (r.text) {
      setText((t) => (t ? `${t} ${r.text}` : r.text))
      setDict({ phase: 'idle', msg: 'Dictated text added. It is only a draft: check it, edit it, then review and confirm.' })
    } else setDict({ phase: 'idle', msg: null })
  }
  useEffect(() => { if (dictationSignal) dictate() }, [dictationSignal]) // eslint-disable-line react-hooks/exhaustive-deps

  const review = () => {
    const t = text.trim()
    if (!t) return
    ask({
      title: 'Publish this official update?',
      lines: [
        { text: `Grievance ${c.id} · ${TYPES[c.type].en}` },
        { text: t, quote: true },
        { text: `It becomes part of the official record and will be explained to the citizen in ${LANGS[target].english} on the next call. It does not close the grievance.`, muted: true },
      ],
      confirmLabel: 'Publish update',
      onConfirm: () => {
        const u = store.publishUpdate({ complaintId: c.id, text: t, lang: scriptLang(t), by: OFFICIAL, assignedTo: needsAssign && assign !== 'none' ? assign : undefined })
        toast({ body: `Official update ${u.id} published for ${c.id}` })
        setText('')
        setDict({ phase: 'idle', msg: null })
      },
    })
  }

  return (
    <VStack gap={3}>
      <TextArea
        label="Publish an official update"
        description="English or தமிழ். It joins the official record and is explained to the citizen on the next call."
        value={text}
        onChange={setText}
      />
      <HStack gap={1} wrap="wrap">
        {QUICK_PHRASES.map((p) => <Token key={p} size="sm" label={p} onClick={() => setText(p)} />)}
      </HStack>
      {text && (
        <Text type="supporting" color="secondary" display="block">
          The citizen will hear it in <b>{LANGS[target].english}</b>:{' '}
          {srcLang === target ? <span lang={target}>{text}</span>
            : preview ? <span lang={target}>{preview}</span>
              : <em>no built-in translation, so it is shown and spoken as written, with a note</em>}
        </Text>
      )}
      <HStack gap={2} wrap="wrap" vAlign="end">
        <Button
          icon={<Icon icon="microphone" />}
          variant={dict.phase === 'idle' ? 'secondary' : 'destructive'}
          label={dict.phase === 'idle' ? 'Dictate' : dict.phase === 'calibrating' ? 'Getting ready…' : 'Listening… tap to stop'}
          onClick={dictate}
        />
        <Selector
          label="Dictation language"
          isLabelHidden
          value={dictLang}
          onChange={(v) => setDictLang(v)}
          options={[{ value: 'en', label: 'English' }, { value: 'ta', label: 'தமிழ்' }]}
        />
        {needsAssign && (
          <Selector
            label="Assign to"
            value={assign}
            onChange={(v) => setAssign(v)}
            options={[{ value: 'none', label: '— not yet —' }, ...Object.entries(DESIGNATIONS).map(([k, v]) => ({ value: k, label: v.en }))]}
          />
        )}
        <div className="mv-fill" />
        <Button variant="primary" label="Review & publish" isDisabled={!text.trim()} onClick={review} />
      </HStack>
      {dict.msg && <Text type="supporting" color="secondary" role="status">{dict.msg}</Text>}
    </VStack>
  )
}

function MarkComplete({ c, ask }) {
  const [text, setText] = useState('')
  if (!['received', 'in_progress'].includes(c.status) || !c.assignedTo) return null
  const review = () => {
    const t = text.trim()
    if (!t) return
    ask({
      title: 'Mark the work complete?',
      lines: [
        { text: `Grievance ${c.id} · ${TYPES[c.type].en}` },
        { text: t, quote: true },
        { text: 'This does NOT close the grievance. The citizen will be asked on a call whether it is actually resolved; it closes only if they explicitly confirm.', muted: true },
      ],
      confirmLabel: 'Mark work complete',
      onConfirm: () => { store.markComplete({ complaintId: c.id, text: t, lang: scriptLang(t), by: OFFICIAL }); setText('') },
    })
  }
  return (
    <VStack gap={2}>
      <Divider />
      <HStack gap={2} vAlign="end" wrap="wrap">
        <div className="mv-grow">
          <TextInput label="Work finished? Record the completion details" value={text} onChange={setText} placeholder="e.g. Pipe repaired and tested" />
        </div>
        <Button label="Review & mark complete" isDisabled={!text.trim()} onClick={review} />
      </HStack>
    </VStack>
  )
}

// ------------------------------------------------------------------ calls + follow-up
function FollowUp({ c, ask }) {
  const [pick, setPick] = useState('tomorrow')
  const [win, setWin] = useState('1')
  const dates = { today: TODAY, tomorrow: nextWorkingDay(TODAY), next_week: addWorkingDays(TODAY, 5) }
  const f = c.followUp
  return (
    <VStack gap={3}>
      <HStack gap={2} vAlign="center" wrap="wrap">
        <Text weight="semibold">Next follow-up</Text>
        {f ? (
          <>
            <Text>{fmtDate(f.date, 'en')} · {windowById(f.windowId)?.label}</Text>
            <Token size="sm" color={FOLLOWUP_TOKEN[f.state]} label={f.state.replace(/_/g, ' ')} />
            {f.attempts ? <Text type="supporting" color="secondary">{f.attempts} attempt(s) used</Text> : null}
          </>
        ) : <Text color="secondary">none scheduled</Text>}
      </HStack>
      <HStack gap={2} vAlign="end" wrap="wrap">
        <Selector
          label="Day"
          value={pick}
          onChange={setPick}
          options={[
            { value: 'today', label: `Today (${fmtDate(dates.today, 'en')})` },
            { value: 'tomorrow', label: `Next working day (${fmtDate(dates.tomorrow, 'en')})` },
            { value: 'next_week', label: `In 5 working days (${fmtDate(dates.next_week, 'en')})` },
          ]}
        />
        <Selector label="Call window" value={win} onChange={setWin} options={DEPARTMENT.callWindows.map((w) => ({ value: String(w.id), label: w.label }))} />
        <Button
          label="Schedule…"
          onClick={() => ask({
            title: 'Schedule this follow-up?',
            lines: [
              { text: `Grievance ${c.id} · ${TYPES[c.type].en}` },
              { text: `${fmtDate(dates[pick], 'en')}, ${windowById(Number(win)).label}`, quote: true },
              { text: 'One call attempt is made in each window; unanswered calls retry in the next window and then escalate to an official. Off-days are not counted.', muted: true },
            ],
            confirmLabel: 'Schedule follow-up',
            onConfirm: () => store.scheduleFollowUp({ complaintId: c.id, date: dates[pick], windowId: Number(win), by: OFFICIAL }),
          })}
        />
      </HStack>
    </VStack>
  )
}

function CallItem({ call }) {
  return (
    <Collapsible
      defaultIsOpen={false}
      trigger={
        <HStack gap={3} vAlign="center" wrap="wrap">
          <Text weight="semibold">{call.id}</Text>
          <Text color="secondary">{call.direction}</Text>
          <Text color="secondary">{when(call.startedAt)}{call.windowId ? ` · ${windowById(call.windowId)?.label}` : ''}</Text>
          <Token size="sm" color={OUTCOME_TOKEN[call.outcome]} label={OUTCOMES[call.outcome] || call.outcome} />
          <Text color="secondary">{call.durationS}s</Text>
        </HStack>
      }
    >
      <VStack gap={2} padding={3}>
        {call.summary && <Text display="block"><b>Auto-generated summary:</b> {call.summary}</Text>}
        <ol className="mv-transcript">
          {call.transcript.map((t, i) => (
            <li key={i}><Text weight="semibold">{t.role === 'bot' ? 'AI' : 'Citizen'}:</Text> <span lang={t.lang}>{t.text}</span></li>
          ))}
          {!call.transcript.length && <li><Text color="secondary">No transcript (the call never connected).</Text></li>}
        </ol>
      </VStack>
    </Collapsible>
  )
}

// ------------------------------------------------------------------ the grievance
export default function Detail({ c, st, ask, startCall, dictationSignal }) {
  const [tab, setTab] = useState('records')
  const updates = st.updates.filter((u) => u.complaintId === c.id).sort((a, b) => b.n - a.n)
  const statements = st.statements
    .filter((s) => s.complaintId === c.id)
    .sort((a, b) => (a.review === b.review ? b.at.localeCompare(a.at) : a.review === 'pending' ? -1 : 1))
  const calls = st.calls.filter((x) => x.complaintId === c.id).slice().reverse()
  const nudges = st.reminders.filter((r) => r.complaintId === c.id).slice().reverse()
  const sms = st.sms.filter((m) => m.complaintId === c.id)
  const audit = st.audit.filter((a) => a.complaintId === c.id).slice().reverse()
  const pending = statements.filter((s) => s.review === 'pending').length
  const review = withinReviewPeriod(c)
  const f = c.followUp

  return (
    <VStack gap={0}>
      <Section variant="transparent" padding={5} dividers={['bottom']}>
        <VStack gap={4}>
          {/* summary card: who/what/where on the left, every action in one column on the right */}
          <div className="mv-summary">
            <VStack gap={3}>
              <HStack gap={2} vAlign="center" wrap="wrap">
                <StatusDot variant={STATUS_DOT[c.status]} label={STATUS_LABEL[c.status].en} />
                <Heading level={2}>{c.id}</Heading>
                <Token color={STATUS_TOKEN[c.status]} label={STATUS_LABEL[c.status].en} />
                {review && <Token color="gray" label="Review period" />}
              </HStack>
              {c.note && (
                <p className="mv-note">
                  <span className="mv-note-label">Latest official note</span>
                  <span lang={c.note.lang}>“{c.note.text}”</span>
                </p>
              )}
              <div className="mv-meta">
                <span><b>{TYPES[c.type].en}</b></span>
                <span>Language <b lang={c.lang}>{LANGS[c.lang].chip}</b></span>
                <span>Filed <b>{fmtDate(c.filed, 'en')}</b></span>
                <span>Assigned <b>{c.assignedTo ? c.assignedTo.en : 'not yet'}</b></span>
                <span>Mobile <b>••••••{c.mobile.slice(-4)}</b></span>
              </div>
              <MetadataList columns="multi" orientation="vertical">
                <MetadataListItem label="Department">{DEPARTMENT.name}</MetadataListItem>
                <MetadataListItem label="Next follow-up">{f ? `${fmtDate(f.date, 'en')} · ${windowById(f.windowId)?.label}` : 'None scheduled'}</MetadataListItem>
                {review && <MetadataListItem label="Review period">until {fmtDate(eligibleOn(c), 'en')}: routine status enquiries not yet eligible</MetadataListItem>}
              </MetadataList>
            </VStack>

            <div className="mv-actions" role="group" aria-label="Actions for this grievance">
              <Button variant="primary" icon={<Icon icon={PhoneIcon} />} label="Start simulated follow-up call" onClick={() => startCall(c.id, 'outbound')} />
              <Button icon={<Icon icon={PhoneIcon} />} label="Simulate citizen calling in" onClick={() => startCall(c.id, 'inbound')} />
              <Button variant="ghost" label="Record an official update" onClick={() => setTab('records')} />
              <Button variant="ghost" label="Schedule a follow-up" onClick={() => setTab('calls')} />
            </div>
          </div>

          {c.status === 'awaiting_confirmation' && (
            <Banner
              status="info"
              title="Work is recorded as complete, but the grievance is not closed"
              description="It stays open until the citizen explicitly confirms on a call that the issue is resolved."
            />
          )}
        </VStack>
      </Section>

      <Section variant="transparent" padding={0}>
        <TabList value={tab} onChange={setTab} hasDivider size="md">
          <Tab value="records" label="Records" endContent={pending ? <Badge variant="warning" label={pending} /> : undefined} />
          <Tab value="calls" label="Calls & follow-up" endContent={<Badge label={calls.length} />} />
          <Tab value="audit" label="Audit trail" endContent={<Badge label={audit.length} />} />
        </TabList>
      </Section>

      <div className="mv-panel-pad">
        {tab === 'records' && (
          <Grid columns={{ minWidth: 300, max: 2 }} gap={4}>
            <div className="mv-record mv-record--official">
            <Section variant="section" padding={4}>
              <VStack gap={3}>
                <HStack justify="between" vAlign="center" wrap="wrap" gap={2}>
                  <Heading level={3}>Official record</Heading>
                  <Token size="sm" color="blue" label="Authorised officials only" />
                </HStack>
                <List hasDividers density="compact" edge="flush">
                  {updates.map((u) => (
                    <ListItem
                      key={u.id}
                      label={<span lang={u.lang}>{u.text}</span>}
                      description={`${when(u.at)} · ${u.by}${u.toldAt ? ' · explained to the citizen' : ''}`}
                      startContent={<Token size="sm" color={KIND_TOKEN[u.kind]} label={u.kind} />}
                    />
                  ))}
                  {!updates.length && <ListItem label="No official updates recorded yet" />}
                </List>
                <Divider />
                <PublishForm key={`${c.id}-${updates.length}`} c={c} ask={ask} dictationSignal={dictationSignal} />
                <MarkComplete key={`mc-${c.id}-${c.status}`} c={c} ask={ask} />
              </VStack>
            </Section>
            </div>

            {/* same white card as the official record, but with a dashed edge: visibly its own, visibly unofficial */}
            <div className="mv-record mv-record--citizen">
            <Section variant="section" padding={4}>
              <VStack gap={3}>
                <HStack justify="between" vAlign="center" wrap="wrap" gap={2}>
                  <Heading level={3}>Citizen's own statements</Heading>
                  <Token size="sm" color="orange" label="Not official · pending review" />
                </HStack>
                <Text type="supporting" color="secondary" display="block">
                  Recorded as the citizen said it, after they confirmed it back. These are never official updates and never change the status.
                </Text>
                {statements.length ? (
                  <List hasDividers density="spacious" edge="flush">
                    {statements.map((s) => (
                      <ListItem
                        key={s.id}
                        align="start"
                        label={
                          <VStack gap={2}>
                            <HStack gap={1} wrap="wrap">
                              <Token size="sm" color={s.review === 'pending' ? 'orange' : 'green'} label={s.review === 'pending' ? 'Pending review' : `Reviewed by ${s.reviewedBy}`} />
                              {s.kind === 'unresolved' && <Token size="sm" color="red" label="Citizen says NOT resolved" />}
                            </HStack>
                            <blockquote className="mv-quote" lang={s.lang}>{s.text}</blockquote>
                            {s.review === 'pending' && (
                              <HStack>
                                <Button
                                  size="sm"
                                  label="Mark reviewed…"
                                  onClick={() => ask({
                                    title: 'Mark this statement as reviewed?',
                                    lines: [
                                      { text: `${c.id} · ${s.id}` },
                                      { text: s.text, quote: true },
                                      { text: 'This records that an official has read it. It does not change the grievance status.', muted: true },
                                    ],
                                    confirmLabel: 'Mark reviewed',
                                    onConfirm: () => store.reviewStatement({ id: s.id, by: OFFICIAL }),
                                  })}
                                />
                              </HStack>
                            )}
                          </VStack>
                        }
                        description={`${s.id} · ${when(s.at)} · ${LANGS[s.lang]?.english}${s.callId ? ` · call ${s.callId}` : ''}`}
                      />
                    ))}
                  </List>
                ) : (
                  <EmptyState isCompact title="Nothing from the citizen yet" description="Anything they add on a call appears here, separate from the official record." />
                )}
              </VStack>
            </Section>
            </div>
          </Grid>
        )}

        {tab === 'calls' && (
          <VStack gap={4}>
            <Section variant="section" padding={4}>
              <VStack gap={3}>
                <Heading level={3}>Follow-up schedule</Heading>
                <FollowUp key={`${c.id}-${f?.state}-${f?.date}`} c={c} ask={ask} />
              </VStack>
            </Section>
            <Section variant="section" padding={4}>
              <VStack gap={2}>
                <Heading level={3}>Calls</Heading>
                <Text type="supporting" color="secondary" display="block">Every attempt, its outcome, the transcript and an auto-generated summary built only from what was recorded.</Text>
                {calls.length ? (
                  <VStack gap={0}>
                    {calls.map((x, i) => (<div key={x.id}>{i > 0 && <Divider />}<CallItem call={x} /></div>))}
                  </VStack>
                ) : <EmptyState isCompact title="No calls yet" description="Start a simulated follow-up call from the header." />}
              </VStack>
            </Section>
            <Grid columns={{ minWidth: 280, max: 2 }} gap={4}>
              <Section variant="section" padding={4}>
                <VStack gap={2}>
                  <Heading level={3}>Nudges to officials</Heading>
                  <List hasDividers density="compact" edge="flush">
                    {nudges.map((r) => (
                      <ListItem
                        key={r.id}
                        label={r.kind.replace(/_/g, ' ')}
                        description={when(r.at)}
                        endContent={<Token size="sm" color={r.answered ? 'green' : 'yellow'} label={r.answered ? 'answered' : 'awaiting update'} />}
                      />
                    ))}
                    {!nudges.length && <ListItem label="None" />}
                  </List>
                </VStack>
              </Section>
              <Section variant="section" padding={4}>
                <VStack gap={2}>
                  <HStack gap={2} vAlign="center" justify="between" wrap="wrap">
                    <Heading level={3}>SMS</Heading>
                    <Token size="sm" color="cyan" label="Simulated · never sent" />
                  </HStack>
                  <List hasDividers density="compact" edge="flush">
                    {sms.map((m) => (
                      <ListItem
                        key={m.id}
                        label={m.kind === 'start' ? 'Workflow start' : 'Workflow end'}
                        description={<span className="mv-code">{when(m.at)} · {m.link || demoPortalLink(c.id)}</span>}
                      />
                    ))}
                    {!sms.length && <ListItem label="None yet" description="Scheduling the first follow-up starts the workflow." />}
                  </List>
                  <Text type="supporting" color="secondary" display="block">
                    No SMS is ever sent from this prototype. The link uses a reserved, non-resolving address.
                  </Text>
                </VStack>
              </Section>
            </Grid>
          </VStack>
        )}

        {tab === 'audit' && (
          <Section variant="section" padding={4}>
            <VStack gap={2}>
              <Heading level={3}>Audit trail</Heading>
              <Text type="supporting" color="secondary" display="block">Every consequential event, newest first. Times use the fixed demo clock.</Text>
              <List hasDividers density="compact" edge="flush">
                {audit.map((a) => (
                  <ListItem
                    key={a.id}
                    label={a.action}
                    description={`#${a.n} · ${when(a.at)}${a.detail ? ` · ${a.detail}` : ''}`}
                    startContent={<Token size="sm" color={a.actor === 'ai' ? 'teal' : a.actor === 'system' ? 'gray' : 'blue'} label={a.actor.startsWith('official') ? a.actor.replace('official:', '') : a.actor} />}
                  />
                ))}
              </List>
            </VStack>
          </Section>
        )}
      </div>
    </VStack>
  )
}
