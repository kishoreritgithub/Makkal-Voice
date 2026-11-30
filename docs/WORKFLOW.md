# Makkal Voice: workflow

How a grievance moves through Makkal Voice, who does what, and what the system does when something goes wrong.
Everything here describes the prototype as built. Calls are **simulated in the browser**, data is **synthetic**,
and the department rules (working days, call windows, holidays) are demo values in `src/lib/policy.js`.

Diagrams use Mermaid, which GitHub renders in place.

## 1. Scope in one paragraph

Makkal Voice follows up on grievances that are **already registered** on a government portal. An official uses a
web dashboard; the citizen only takes a phone call. The system explains **official** updates to the citizen, takes the
citizen's own words as a **separate** record, and lets a grievance close only when an official marks the work complete
**and** the citizen explicitly confirms. It never registers a new complaint, never invents an update, date or promise,
and never closes a grievance on its own.

## 2. Who does what

| Actor | How they interact | What they can do |
|---|---|---|
| **Official** | Web dashboard (typed or voice commands) | Publish an update, mark work complete, schedule a follow-up, start a call, mark a citizen statement reviewed. Every change shows a confirmation first. |
| **Citizen** | A phone call (played by the person using the demo) | Verify identity, hear the official update, add their own statement, confirm or dispute that the work is done. |
| **Call engine** | `src/lib/dialog.js` | Speaks fixed templates in Tamil, Hindi or English, filled from stored fields. Cannot write a status. |
| **Optional AI** | Sarvam (speech), Claude (text) behind the server | Claude can only label what the citizen meant and translate an officer's note. Without keys, rules and a phrase glossary take over. |
| **System rules** | `src/lib/policy.js` | Working days, review period, call windows, the "update overdue" threshold. |

## 3. The life of a grievance

A grievance has four statuses. Only two people can move it, and only in these ways.

```mermaid
stateDiagram-v2
    [*] --> Received
    Received --> InProgress: Official publishes an update and assigns an officer
    InProgress --> AwaitingCitizen: Official marks the work complete
    Received --> AwaitingCitizen: Official marks the work complete, once an officer is assigned
    AwaitingCitizen --> Resolved: Citizen explicitly confirms on a call
    AwaitingCitizen --> AwaitingCitizen: Citizen says NOT resolved, or the answer is unclear
    Resolved --> [*]
```

- **Marking complete needs an assigned officer** (the dashboard hides the form until one is assigned) and does not
  close the grievance. The status becomes *Awaiting citizen*, and the dashboard says "Work is recorded as complete,
  but the grievance is not closed".
- **"No" does not reopen or close anything.** The citizen's explanation is saved as a statement marked
  *Citizen says NOT resolved*, sent to officials for review, and the grievance stays *Awaiting citizen*.
- **An unclear answer** (asked twice) is recorded as ambiguous and the grievance stays open.
- Citizen statements never change the status. Neither does an official reviewing one.

## 4. End-to-end flow

```mermaid
flowchart TD
    A["Official opens a grievance on the dashboard"] --> B["Official picks an update, reviews it, confirms"]
    B --> C["Update saved as an OFFICIAL record, audit entry written"]
    C --> D["Official schedules a follow-up: date and call window, confirmed first"]
    D --> E["Simulated call goes out in the grievance's language"]
    E --> F{"Citizen answers?"}
    F -- "No" --> G["Attempt recorded, next window the same day"]
    G --> H{"Third attempt used?"}
    H -- "No" --> E
    H -- "Yes" --> I["Escalated to an official, follow-up marked exhausted"]
    F -- "Yes" --> J["Outbound call flow, section 5"]
    J --> K["Call log, transcript and summary saved"]
    K --> L["Citizen statements wait in their own card, pending official review"]
    L --> M["Official reviews, then decides the next step"]
```

The follow-up day is today, the next working day, or five working days on; the window is one of the three in
section 8. An official can also start a call at any time with **Start simulated follow-up call**, or play the citizen
ringing in with **Simulate citizen calling in**.

## 5. Outbound call: the AI calls the citizen

```mermaid
flowchart TD
    S["Greeting says nothing about the grievance, then: am I speaking with the person who filed it?"] --> W{"Answer"}
    W -- "No" --> X["Politely ends. Nothing is shared. Outcome: wrong person"]
    W -- "Yes" --> V["Ask the last four digits of the registered mobile"]
    V --> OK{"Match?"}
    OK -- "No, first time" --> V
    OK -- "No, second time" --> L["Locked. Outcome: verification failed"]
    OK -- "Yes" --> R["Verified. Now the grievance is named"]
    R --> ST{"Grievance status"}
    ST -- "Resolved" --> CL["States the date it was confirmed resolved"]
    ST -- "Awaiting citizen" --> CN["Reads the official completion note, translated, then: has the issue actually been resolved?"]
    CN -- "Yes" --> RES["Status becomes Resolved, end SMS simulated"]
    CN -- "No" --> UN["Asks what is still not resolved, echoes it back, saves it as a statement"]
    CN -- "Unclear twice" --> AM["Leaves it open, records ambiguous"]
    ST -- "Received or in progress" --> UPD{"Latest official update not yet explained?"}
    UPD -- "Yes" --> EX["Explains it in the citizen's language, original text shown beneath, marks it as told"]
    UPD -- "No" --> NO["Says plainly there is no new update"]
    NO --> NU["Nudges officials, unless nudged within the last 48 hours"]
    EX --> AN["Anything to add for the officials?"]
    NU --> AN
    CL --> AN
    RES --> AN
    UN --> AN
    AM --> AN
    AN --> SM["Statement sub-flow, section 7"]
    AN --> END["Call ends. Outcome and summary are built from recorded facts"]
```

Key behaviours:

- **Nothing is revealed before verification.** The opening is generic. The grievance type and number are spoken only
  after the last four digits match. A wrong person hears nothing about it.
- **Update explained once.** On an outbound call a given official update is explained once (`toldAt`); later calls say
  "no new official update since …".
- **Nudges are honest.** The "I nudged them" line is created only after the officials' queue write succeeds
  (see section 9).

## 6. Inbound call: the citizen rings in

```mermaid
flowchart TD
    G["Greets, asks for the complaint number"] --> ID["Reads the number back: correct?"]
    ID -- "No" --> G
    ID -- "Yes, found" --> V["Asks the last four digits of the registered mobile"]
    ID -- "Yes, not found" --> MB["Asks the registered mobile number"]
    MB --> OTP["Asks the one-time code, a fixed demo value shown on screen"]
    OTP --> PK{"One grievance on that number?"}
    PK -- "Several" --> PICK["Asks which one, by type or by position"]
    V --> DS["Verified"]
    PK -- "One" --> DS
    PICK --> DS
    DS --> RP{"Inside the review period?"}
    RP -- "Yes" --> RV["Says when a routine enquiry becomes possible, still takes the citizen's input"]
    RP -- "No" --> STS["Status line, then the latest official update, or says there is none"]
    STS --> OD{"No official update recorded, and more than 7 days since filing?"}
    OD -- "Yes" --> NUD["Nudges officials, unless nudged within the last 48 hours"]
    RV --> AN["Anything else?"]
    NUD --> AN
    STS --> AN
    AN --> IN{"What the citizen wants"}
    IN -- "Who or when" --> WH["Names the assigned officer, or says it cannot give a date"]
    IN -- "Remind officials" --> RM["Nudges, only if overdue and not nudged in the last 48 hours"]
    IN -- "New complaint" --> NC["Declines: Makkal Voice only follows up filed grievances"]
    IN -- "Adds information" --> SM["Statement sub-flow, section 7"]
    IN -- "Done" --> BY["Thanks and ends"]
```

Two wrong last-four attempts, or two wrong one-time codes, lock the call. On a grievance that is *Awaiting citizen*
the inbound call goes straight to the resolution question, exactly as in section 5.

## 7. The citizen statement sub-flow

Used by both call directions. The citizen's own words are kept apart from every official record.

```mermaid
flowchart LR
    A["Please tell me what you would like to add"] --> B["Citizen speaks or types"]
    B --> C["One relevant follow-up question"]
    C --> D["Reads it back: I understood ... It is not an official update. Is that correct?"]
    D -- "Yes" --> E["Saved as a statement, review: pending"]
    D -- "No, first time" --> A
    D -- "No, second time" --> F["Discarded, nothing recorded"]
```

When the citizen is explaining why work is *not* resolved, the follow-up question is skipped and their words are read
back straight away. If nothing usable is heard twice, it is dropped rather than recording a guess. A long descriptive sentence is never
mistaken for a command such as "repeat" or "slowly" (only short utterances count as commands).

## 8. Rules that govern timing

| Rule | Value in the demo | Where |
|---|---|---|
| Review period before a routine status enquiry is eligible | 5 working days after filing; Mon to Fri; 25 Dec 2026 is a holiday | `policy.js` |
| Who it applies to | Inbound routine enquiries only. Outbound follow-up calls are not blocked by it. | `dialog.js` |
| "Update overdue" | More than 7 calendar days since the last official update (or filing, if none) | `policy.js` |
| Call windows | 9:00 to 12:00, 12:00 to 3:00, 3:00 to 6:00; one attempt in each | `policy.js` |
| Attempts | A no-answer uses one attempt and schedules the next window the same day; the third no-answer escalates | `store.js` |
| Nudge to officials | Never twice for the same grievance inside 48 hours | `store.js` |
| Demo clock | Frozen at 26 Nov 2026, 10:15 so every run is the same | `clock.js` |

Follow-up states: `scheduled`, `retry`, `exhausted` (escalated), `done` (call completed), `needs_attention` (any other
outcome, such as wrong person or verification failed).

## 9. When something goes wrong

| What happens | What the system does |
|---|---|
| The speech is not understood | Says so and re-asks. After two misses it offers the keypad or buttons. |
| The microphone stays quiet for 6 seconds | Re-asks more briefly once, then hands control back ("tap the mic when ready"). |
| A noisy room | Calibrates for about 1 second, asks the person to hold the phone closer. |
| Wrong person answers | Ends politely; nothing about the grievance is shared; outcome *Wrong person*. |
| Verification fails twice | Locks the call; outcome *Verification failed*. |
| **Grievance records unreachable** | Says "I can't get the status right now", shows nothing, offers a retry. The screen never keeps a status it can no longer confirm. |
| **Officials' queue unreachable** | Says the officials could not be reached. It never claims a nudge it did not save. |
| No answer to the outbound call | Records the attempt, schedules the next window, escalates after the third. |
| The citizen switches language | Switches on an explicit request ("Tamil-la pesunga") or after two turns in the new language. |
| The citizen asks for something outside scope | A new complaint is declined with an explanation; nothing is registered. |
| Sarvam or Claude key missing or failing | Browser speech and rule-based intent labelling take over; the officer's note is translated from a phrase glossary, or shown exactly as written. |

The demo has switches for the outages and the noisy room under **Demo controls** inside a call.

## 10. What an official does on the dashboard

```mermaid
flowchart LR
    Q["Queue with filters: All, Follow-ups due, Needs review, Awaiting citizen, Update awaited"] --> O["Open a grievance"]
    O --> R["Records tab: Official record beside Citizen's own statements"]
    O --> C["Calls and follow-up tab: schedule, call, transcripts, summaries"]
    O --> A["Audit trail tab: every action with who did it"]
```

- **Always confirmed first:** publish an update, mark work complete, schedule a follow-up, mark a statement reviewed.
- **Runs immediately (read-only):** find a grievance, filter the queue, open a record.
- **Voice or typed commands** (header bar): "Find grievance 05230", "Show overdue complaints", "Schedule another
  follow-up tomorrow" (asks to confirm). "Close the grievance 04817" only **opens** it; there is no command that closes.
- A misheard command changes nothing, because nothing is saved without the confirmation.

## 11. What is recorded, and where

| Record | Written by | Notes |
|---|---|---|
| Official updates (`update`, `completion`) | An official | The only source of status the citizen hears. Marked when explained on a call. |
| Citizen statements | The call engine | Separate collection. Pending until an official reviews. Never change status. |
| Calls | The call engine | Direction, language, window, duration, outcome, transcript, summary. All marked synthetic. |
| Call summary | Built from recorded facts | Verified or not, update explained, nudged, resolution answer, statements saved. Never free text. |
| Nudges to officials | The call engine | Written to the queue first; "I nudged them" is spoken only after it succeeds. |
| SMS | The system | Start SMS on the first scheduled follow-up; end SMS on resolution. Always labelled "SIMULATED, not sent", with a reserved non-resolving link. |
| Audit trail | Everyone | One line per action, with actor (official, AI or system). |

## 12. Where each part lives

| Part | File |
|---|---|
| Call engine (inbound and outbound state machine) | `src/lib/dialog.js` |
| Every spoken line in Tamil, Hindi, English | `src/lib/i18n.js` |
| Records, rules that change status, audit | `src/lib/store.js` |
| Working days, windows, overdue threshold | `src/lib/policy.js` |
| Call outcome and summary | `src/lib/callSummary.js` |
| Official voice commands | `src/lib/officialVoice.js` |
| Dashboard, grievance view, call screen | `src/views/Dashboard.jsx`, `Detail.jsx`, `CallScreen.jsx` |
| Optional Sarvam and Claude, behind the server | `server/proxy.mjs` |

Tests for the rules above: `npm test` (52 tests across `test/flow.test.mjs`, `test/call.test.mjs`, `test/official.test.mjs`).
