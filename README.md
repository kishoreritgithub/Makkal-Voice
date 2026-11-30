# Makkal Voice (மக்கள் குரல்)

A multilingual, voice-first **follow-up** system for public grievances that are **already registered**
on the government portal. Citizens use an ordinary phone call (no app); officials use this web
dashboard. It never registers new complaints, never invents an update, and never closes a grievance
on its own.

> **Prototype.** All data is synthetic and labelled "Demo: synthetic data". **Calls are simulated in
> the browser** (microphone + speakers); nothing is connected to a phone network, and no SMS is sent.

## Run it (one command, no keys needed)

```bash
docker compose up --build
```

Open **http://localhost:3000**. The app starts and works with **no `.env` file and no API keys**:
speech uses the browser's own engines, and the header shows "key not set" for the optional services.

Without Docker:

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # 52 tests: call flows, safety rules, working-day policy, official voice
npm run build && npm start   # the same production server the container runs (port 8787, or PORT=3000)
```

Use **Chrome or Edge** for the microphone. Everything also works without a mic: every voice step has a
typed box, keypad and buttons.

## What you can do (3-minute tour)

The clock is fixed at **26 Nov 2026, 10:15** so every line is reproducible.

1. **Sign in, then the dashboard.** *Sign in as Department Official* (demo account, no password). The
   Dashboard shows counts, a status chart, language and call-outcome bars, follow-ups, statements to review and
   recent activity, all computed from the demo records (no trends or invented rates). The navy sidebar's
   *Grievance management* items open the queue (all, follow-ups due, needs review, awaiting citizen, update
   awaited). Open `TN-2026-04817` (water, Tamil).
2. **Official publishes an update.** Pick "Work has started" → *Review & publish* → a confirmation box
   explains exactly what will happen → *Publish update*. (Voice: "Dictate a note", then edit and confirm.)
3. **Start simulated follow-up call.** The call rings first ("Calling the registered number…"); you play the
   citizen, so choose *Citizen answers* (or *No answer* to see the retry path). The AI speaks the grievance's
   language (Tamil). The opening is generic; nothing about the grievance is said until the person confirms
   identity and gives the last four digits of the registered mobile (`4821`, typed, on the keypad, or spoken as
   "naalu ettu rendu onnu"). It then explains the latest **official** update, translated, with the officer's
   original text underneath.
4. **Citizen adds information.** "Yes" → speaks freely → the AI asks one relevant follow-up, repeats back
   what it understood, and says it is *not an official update* before saving.
5. **Back on the dashboard** (*Records* tab): the citizen's words are in their own card, "Citizen's own
   statements", with a dashed edge and an orange "Not official · pending review" tag. It sits beside the
   solid-edged **Official record** card and never changes it. The *Calls & follow-up* tab has the call log with
   transcript and an auto-generated summary, and the *Audit trail* tab lists every action.
6. **Closing rule.** Open `TN-2026-03961` (garbage, Hindi): officials marked the work complete, but it
   stays open until the citizen **explicitly confirms** on a call. "Haan" → resolved. "Nahi" → the
   explanation goes to an official for review and the grievance stays open.
7. **Official voice.** Type or say: "Find grievance 05230", "Show overdue complaints", "Schedule another
   follow-up tomorrow" (asks you to confirm; saving needs "confirm"), "Close the grievance 04817" (only opens it).

Other things to try: `TN-2026-07003` is inside its review period (inbound call explains when a routine
status enquiry becomes eligible, working days only, and still takes information). **Simulate citizen
calling in** runs the inbound flow (reference → verification → status). Failure paths are under *Demo
controls* in a call: noisy room, records outage, officials-queue outage; "No answer" uses an attempt and
retries in the next window, escalating after the third.

| Grievance | Language | Registered mobile ends | Shows |
|---|---|---|---|
| `TN-2026-04817` water | Tamil | 4821 | no official update → officials nudged |
| `TN-2026-05230` street light | Tamil | 4821 | citizen statement pending review |
| `TN-2026-03961` garbage | Hindi | 1177 | work complete, awaiting citizen confirmation |
| `TN-2026-06102` pension | English | 6650 | received, unassigned |
| `TN-2026-07003` drainage | Tamil | 7003 | inside the review period |

The full workflow, with diagrams for the grievance lifecycle, the outbound and inbound calls and every failure path,
is in [docs/WORKFLOW.md](docs/WORKFLOW.md).

## Rules the code enforces (and tests cover)

* **No invention.** Every spoken status line is a fixed template filled from stored fields. An update is
  only explained if an official recorded one; otherwise the citizen is told plainly there is none and the
  officials are nudged. The AI (optional LLM) can only label an intent or translate an officer's note.
* **Separate records.** Official updates, citizen statements, calls/transcripts/summaries, nudges, SMS and
  the audit log are separate collections. A citizen statement can never become an official update.
* **Closing.** A grievance is *resolved* only if an official marked the work complete **and** the citizen
  explicitly confirmed. "Not resolved" is recorded for review and nothing is closed; an unclear answer
  leaves it awaiting confirmation.
* **Privacy.** The outbound opening names nothing. Details are released only after identity + last-4
  verification; two failures end the call. Wrong person: nothing is shared.
* **Safe official voice.** Reads/searches run at once; publish, schedule, mark-complete and review always
  show a confirmation first. A misheard command changes nothing.
* **Honest outages.** "I can't get the status right now" shows nothing and guesses nothing. If the
  officials' queue is down, the AI never claims it nudged anyone.
* **Simulation is labelled.** A permanent banner says the call is simulated; SMS entries are
  "SIMULATED · not sent" with a reserved non-resolving link; working-day maths skips weekends/holidays.

## How it is built

```
src/lib/dialog.js     the call engine: inbound + outbound state machine (pure logic, no DOM)
src/lib/i18n.js       every spoken line as a fixed template (Tamil / Hindi / English)
src/lib/store.js      shared store: grievances, official updates, citizen statements, calls, nudges, SMS, audit
src/lib/policy.js     department rules: working days, review period, call windows
src/lib/intents.js    yes/no, language detection, intents, "Tamil-la pesunga"
src/lib/digits.js     "naalu ettu", "char", "double zero" -> digits
src/lib/officialVoice.js  official voice-command parser
src/lib/callSummary.js    call outcome + summary built from recorded facts only
src/lib/voice.js      listen() (1 s noise check, 6 s silence) and speak(); browser engines or Sarvam
src/views/Dashboard.jsx   header, voice bar, grievance queue     src/views/Detail.jsx  one grievance: separate record panels
src/views/CallScreen.jsx  the simulated call (Dialog + Chat components)
src/lib/dashboardModel.js filters and display mappings for the dashboard (pure, no React)
server/proxy.mjs      serves the built app on one port; optional Sarvam + Claude behind the server
```

React 19 + Vite; Node 22 server; state in the browser's `localStorage` (no database yet).

**UI: the [Astryx](https://astryx.atmeta.com/) design system** (`@astryxdesign/core` with the neutral theme, bundled
fonts, no CDN). The dashboard follows Astryx's layout rules: a header region, a side panel with the queue, grievances
as rows rather than cards, `Section` as the container, `Token`/`StatusDot` for status, `Dialog` for confirmations,
the `Chat` components for the call transcript, and toasts for confirmations. Light by default with a dark-mode switch.
On top of Astryx sits a brand layer taken from the team's own design: a demo sign-in screen (one synthetic Department
Official account, no password), a navy sidebar whose items are the queue filters, a teal mark, and Sora + Public Sans
type (bundled with `@fontsource`, no CDN). Citizens never sign in; their only interface is the phone call.
Custom CSS (`src/app.css`) is layout only and uses Astryx tokens, never hardcoded colors. The UI packages are dev
dependencies: they are bundled by Vite, so the runtime image carries only the small Node server.

## Optional: Sarvam speech + Claude (keys stay on the server)

Copy `.env.example` to `.env` and fill in `SARVAM_API_KEY` and/or `ANTHROPIC_API_KEY`
(or export them; Docker Compose passes them through). With Sarvam, speech-to-text auto-detects the
language and speech uses Sarvam voices; with Claude, unclear intents get a label and officer notes missing
from the built-in glossary are translated. `npm run check:api` tests whichever keys are present. If a key is
missing the UI says "key not set" and falls back to browser speech and rules.

## Honest limits

* **Not a real telephone call.** Real phone calls need a telephony provider and are out of scope here.
* **Telugu is not implemented yet** (Tamil, Hindi and English are). Not claimed until tested.
* Sarvam and Claude paths follow their current docs but have not been run with real keys here.
* Web Speech cannot auto-detect language (Sarvam can); many desktops lack Tamil/Hindi voices, in which
  case replies appear as captions only.
* No database: data lives in the browser. A real deployment needs persistence, authentication for
  officials, and the department's real calendar and rules.
