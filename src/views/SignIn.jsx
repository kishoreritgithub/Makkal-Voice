// Officials' sign-in screen (visual design from the team's Bolt prototype). It is a demo gate, not
// authentication: one synthetic account, no password, nothing sent anywhere. Citizens never sign in;
// their only interface is a phone call.
import PhoneIcon from '../components/PhoneIcon.jsx'
import { OFFICIAL } from '../lib/dashboardModel.js'

export default function SignIn({ onSignIn }) {
  return (
    <div className="mv-signin">
      <section className="mv-signin-hero" aria-label="About Makkal Voice">
        <div className="mv-brand">
          <span className="mv-logo"><PhoneIcon width="22" height="22" /></span>
          <span className="mv-brand-text">
            <b>Makkal Voice</b>
            <small>Voice-First Public Grievance Follow-Up</small>
          </span>
        </div>

        <div className="mv-hero-body">
          <h1>Grievance follow-up, through an ordinary phone call.</h1>
          <p className="mv-hero-text">
            Makkal Voice calls citizens in the language of their grievance, explains the latest official update
            recorded by the department, records anything they want to add, and asks them to confirm once the
            work is complete.
          </p>
          <div className="mv-chips" aria-label="Call languages">
            <span className="mv-chip" lang="ta">தமிழ்</span>
            <span className="mv-chip" lang="hi">हिन्दी</span>
            <span className="mv-chip">English</span>
          </div>
        </div>

        <p className="mv-hero-note">
          Hackathon prototype. All grievance records, citizens and calls are synthetic demonstration data, not real
          government data. Calls are simulated in the browser; no real telephone calls are made.
        </p>
      </section>

      <main className="mv-signin-main">
        <div className="mv-signin-card">
          <div>
            <h2 className="mv-signin-title">Officials sign in</h2>
            <p className="mv-signin-sub">This prototype uses one demo account for evaluation. No password.</p>
          </div>

          <div className="mv-role" aria-current="true">
            <b>Department Official</b>
            <span>Demo Municipal Department (synthetic): publish updates, mark work complete, review citizen statements, run follow-up calls.</span>
            <small>{OFFICIAL}</small>
          </div>

          <button type="button" className="mv-signin-btn" onClick={onSignIn}>Sign in as Department Official</button>

          <p className="mv-signin-hint">
            Citizens never sign in. Their only interface is a phone call, simulated here from the dashboard.
          </p>
        </div>
      </main>
    </div>
  )
}
