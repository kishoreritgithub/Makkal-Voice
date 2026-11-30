// Overview dashboard (layout from the team's Bolt design). Every number and chart is computed from the
// store's synthetic records: no trend arrows, no percentages that the data does not support.
import { LANGS, STATUS_LABEL } from '../lib/i18n.js'
import { OUTCOMES } from '../lib/callSummary.js'
import { windowById } from '../lib/policy.js'
import { STATUS_SHORT, when } from '../lib/dashboardModel.js'

const STATUS_ORDER = ['received', 'in_progress', 'awaiting_confirmation', 'resolved']
const STATUS_COLOR = { received: '#2f6fc8', in_progress: '#c9821a', awaiting_confirmation: '#1a9c8b', resolved: '#2e9d5b' }
const OUTCOME_COLOR = { completed: '#1a9c8b', no_answer: '#8a94a6', wrong_person: '#d0493f', verification_failed: '#d0493f', dropped: '#c9821a', in_progress: '#2f6fc8' }

const ICONS = {
  inbox: ['M4 13l2.5-7h11L20 13', 'M4 13v6h16v-6', 'M4 13h5l1 2h4l1-2h5'],
  clock: ['M12 4a8 8 0 100 16 8 8 0 000-16z', 'M12 8v4l3 2'],
  calendar: ['M5 6h14v14H5z', 'M5 10h14', 'M9 4v4', 'M15 4v4'],
  phone: ['M5 4h3.2l1.6 4-2 1.3a11 11 0 005.9 5.9l1.3-2 4 1.6V18a2 2 0 01-2 2A15 15 0 013 6a2 2 0 012-2z'],
  shield: ['M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z', 'M9 12l2 2 4-4'],
  note: ['M6 3h9l4 4v14H6z', 'M9 12h6', 'M9 16h6'],
}
function Glyph({ name }) {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICONS[name].map((d) => <path key={d} d={d} />)}
    </svg>
  )
}

function Donut({ parts }) {
  const total = parts.reduce((n, p) => n + p.value, 0)
  const r = 58
  const C = 2 * Math.PI * r
  let offset = 0
  return (
    <svg viewBox="0 0 160 160" width="160" height="160" role="img" aria-label={parts.map((p) => `${p.label}: ${p.value}`).join(', ')}>
      <circle cx="80" cy="80" r={r} fill="none" stroke="var(--color-background-muted)" strokeWidth="24" />
      {parts.filter((p) => p.value > 0).map((p) => {
        const len = (p.value / total) * C
        const el = (
          <circle key={p.key} cx="80" cy="80" r={r} fill="none" stroke={p.color} strokeWidth="24"
            strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-offset} transform="rotate(-90 80 80)" />
        )
        offset += len
        return el
      })}
      <text x="80" y="78" textAnchor="middle" className="mv-donut-num">{total}</text>
      <text x="80" y="98" textAnchor="middle" className="mv-donut-cap">grievances</text>
    </svg>
  )
}

function Bars({ rows }) {
  const max = Math.max(1, ...rows.map((r) => r.value))
  return (
    <div className="mv-bars">
      {rows.map((r) => (
        <div className="mv-bar-row" key={r.label}>
          <span className="mv-bar-label">{r.label}</span>
          <span className="mv-bar-track"><span className="mv-bar-fill" style={{ width: `${(r.value / max) * 100}%`, background: r.color }} /></span>
          <span className="mv-bar-value">{r.value}</span>
        </div>
      ))}
    </div>
  )
}

export default function Overview({ st, counts, onOpen, onFilter }) {
  const pendingStmts = st.statements.filter((s) => s.review === 'pending')
  const callsDone = st.calls.filter((c) => c.outcome === 'completed').length
  const stats = [
    { icon: 'inbox', tone: '#17365d', value: st.complaints.length, label: 'Total grievances', filter: 'all' },
    { icon: 'clock', tone: '#c9821a', value: counts.overdue, label: 'Update awaited from officials', filter: 'overdue' },
    { icon: 'calendar', tone: '#1a9c8b', value: counts.due, label: 'Follow-ups due', filter: 'due' },
    { icon: 'phone', tone: '#2f6fc8', value: callsDone, label: 'Calls completed (simulated)', filter: null },
    { icon: 'shield', tone: '#2e9d5b', value: counts.confirm, label: 'Awaiting citizen confirmation', filter: 'confirm' },
    { icon: 'note', tone: '#d0493f', value: pendingStmts.length, label: 'Citizen statements to review', filter: 'review' },
  ]
  const statusParts = STATUS_ORDER.map((k) => ({
    key: k, label: STATUS_LABEL[k].en, color: STATUS_COLOR[k], value: st.complaints.filter((c) => c.status === k).length,
  }))
  const langRows = ['ta', 'hi', 'en'].map((l) => ({
    label: LANGS[l].english, value: st.complaints.filter((c) => c.lang === l).length, color: '#e3a33b',
  }))
  const outcomeRows = Object.keys(OUTCOMES).filter((o) => o !== 'in_progress').map((o) => ({
    label: OUTCOMES[o], value: st.calls.filter((c) => c.outcome === o).length, color: OUTCOME_COLOR[o],
  }))
  const followUps = st.complaints.filter((c) => c.followUp && c.status !== 'resolved')
    .sort((a, b) => (a.followUp.date + a.followUp.windowId).localeCompare(b.followUp.date + b.followUp.windowId))
  const activity = st.audit.slice().sort((a, b) => b.n - a.n).slice(0, 6)

  return (
    <div className="mv-page">
      <div className="mv-page-head">
        <div>
          <h1 className="mv-page-title">Dashboard</h1>
          <p className="mv-page-sub">Follow-up on grievances already registered on the portal · Demo Municipal Department</p>
        </div>
        <span className="mv-pill-sim">Simulated</span>
      </div>

      <div className="mv-stat-grid">
        {stats.map((s) => {
          const body = (
            <>
              <span className="mv-stat-icon" style={{ background: s.tone }}><Glyph name={s.icon} /></span>
              <span className="mv-stat-value">{s.value}</span>
              <span className="mv-stat-label">{s.label}</span>
            </>
          )
          return s.filter
            ? <button key={s.label} type="button" className="mv-stat is-link" onClick={() => onFilter(s.filter)}>{body}</button>
            : <div key={s.label} className="mv-stat">{body}</div>
        })}
      </div>

      <div className="mv-grid3">
        <section className="mv-card" aria-label="Grievance status distribution">
          <h2 className="mv-card-title">Grievance status distribution</h2>
          <div className="mv-donut-wrap">
            <Donut parts={statusParts} />
            <ul className="mv-legend">
              {statusParts.map((p) => (
                <li key={p.key}><span className="mv-swatch" style={{ background: p.color }} />{p.label}<b>{p.value}</b></li>
              ))}
            </ul>
          </div>
        </section>
        <section className="mv-card" aria-label="Language distribution">
          <h2 className="mv-card-title">Language distribution</h2>
          <Bars rows={langRows} />
          <p className="mv-card-foot">Calls run in the language recorded on the grievance.</p>
        </section>
        <section className="mv-card" aria-label="Call outcomes">
          <h2 className="mv-card-title">Call outcomes</h2>
          <Bars rows={outcomeRows} />
          <p className="mv-card-foot">{st.calls.length} simulated calls in this demo session.</p>
        </section>
      </div>

      <div className="mv-grid3">
        <section className="mv-card" aria-label="Scheduled follow-ups">
          <h2 className="mv-card-title">Scheduled follow-ups</h2>
          <ul className="mv-list">
            {followUps.map((c) => (
              <li key={c.id}>
                <button type="button" className="mv-list-item" onClick={() => onOpen(c.id)}>
                  <span><b>{c.id}</b><small>{c.followUp.date} · {windowById(c.followUp.windowId)?.label}</small></span>
                  <span className="mv-chip-status" style={{ color: STATUS_COLOR[c.status] }}>{STATUS_SHORT[c.status]}</span>
                </button>
              </li>
            ))}
            {!followUps.length && <li className="mv-empty">No follow-ups scheduled.</li>}
          </ul>
        </section>
        <section className="mv-card" aria-label="Citizen statements to review">
          <h2 className="mv-card-title">Citizen statements to review</h2>
          <ul className="mv-list">
            {pendingStmts.slice(0, 4).map((s) => (
              <li key={s.id}>
                <button type="button" className="mv-list-item is-quote" onClick={() => onOpen(s.complaintId)}>
                  <span lang={s.lang} className="mv-quote-line">“{s.text.length > 110 ? `${s.text.slice(0, 110).trim()}…` : s.text}”</span>
                  <small>{s.complaintId} · {when(s.at)} · not official, pending review</small>
                </button>
              </li>
            ))}
            {!pendingStmts.length && <li className="mv-empty">Nothing waiting for review.</li>}
          </ul>
        </section>
        <section className="mv-card" aria-label="Recent activity">
          <h2 className="mv-card-title">Recent activity</h2>
          <ul className="mv-list">
            {activity.map((a) => (
              <li key={a.id} className="mv-activity">
                <b>{a.action}</b>
                <small>{a.complaintId ? `${a.complaintId} · ` : ''}{when(a.at)} · {a.actor.startsWith('official') ? 'official' : a.actor}</small>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <p className="mv-page-note">
        All figures are counted from the {st.complaints.length} synthetic demo grievances and the calls made in this session.
        No trends or rates are shown: a demo has no history to compute them from.
      </p>
    </div>
  )
}
