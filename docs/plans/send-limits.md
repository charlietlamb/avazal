# Send limits: what can stop or delay a send, and how we show it

Status: decided 2026-10-20 and built.

**Decision (Charlie):** warm-up is **advice only**, and warnings never block. Built as:
- `SendVerdicts` adds a `warm_up_pace` warning when a domain with Warm-up on has passed the day's new-contact budget. `SendGuard` never sets a send time; there is no ramp slot any more, and the scheduling half of `ramp.ts` (working hours, spacing, `RAMP_WORKDAY_END_HOUR`, `RAMP_WORKING_DAYS`, `RAMP_MIN_GAP_MINUTES`) is gone.
- `useSendGate(initial)` runs the verdict as a preflight: `watch(source)` is called from the compose form listener and the reply editor's `onChange`, debounced 500 ms, cached under `["send-check", key]` for 30 s. Blocks and warnings show in "Before you send" before the click. At click, `review(source)` reuses the cached verdict when the key matches. Warnings send on one click; overridable blocks still confirm; hard blocks refuse with the reason.
- Limits: 100 recipients per message (Gmail API) and 500 messages a day from a personal @gmail.com mailbox.

The proposal below is kept for context. Options 1–3 and the `expect` contract are not needed now that nothing holds a send.

## The rule

**Send sends.** After you click Send, the message goes out once the undo window (`MAIL_UNDO_SECONDS`, 5 s) ends. If anything would make Send do something else (hold it, schedule it, or refuse it), the composer says so **before the click**: on the button and in a notice above the box. The server never quietly does something the button didn't say.

## How it works today (end to end)

1. **Click.** `useComposeForm.submit` (new mail) and `useDraftComposer.submit` (replies) run `planSend` (recipients typed) and then `useSendGate.review`.
2. **Verdict, at click time only.** `POST …/verdict` → `SendVerdicts.review` returns `{ blocks, warnings, slot? }`.
   - `verdictCheck` on the client: a hard block shows its text as a notice; overridable blocks open a confirm dialog; warnings show `SendWarnings` and need a second Send ("Send again to send it as it is").
   - **`verdict.slot` is ignored on the client.** The client knows the send will be held and says nothing.
3. **Accept.** The send API calls `SendGuard.review` on the server. It reruns the verdict and returns `sendAt = slot?.sendAt`, which `Outbox.enqueue` uses in place of the undo window.
4. **Toast.** `firstPhase` sees `sendAt > undoUntil` and calls it `Scheduled`, so the toast reads "Sends tomorrow at 9:00 AM". This is the first time the user hears about the hold. Since #44 it also has **Send now** (`POST /v1/mail/outbox/:id/send-now`).
5. **Delivery.** `OutboxDelivery` sends through Gmail:
   - `RateLimited` / `Transient` → backoff retries, toast "Gmail is busy. Retrying in Ns";
   - `AuthRevoked` → `ReconnectRequired`, toast "Not sent. Reconnect Gmail";
   - `Rejected` / retries exhausted → "Couldn't send to X · Open draft".
6. **Settings.** Sending health shows DNS/Postmaster checks, warm-up progress, and (since #44) a warm-up switch per domain. Since #45 the switch is **off** by default.

That's why Charlie saw the bug: steps 2–4 meant Send could turn into "scheduled for 9 AM" with nothing on screen until after the click.

## Every limit, and whether we should respect it

Sources: [Gmail sending limits in Workspace](https://support.google.com/a/answer/166852), [Gmail API quota](https://developers.google.com/workspace/gmail/api/reference/quota), [Email sender guidelines](https://support.google.com/a/answer/81126).

### A. Google's hard limits. Breaking one fails the send or locks sending for up to 24 h.

| # | Limit | Value | Today | Respect? |
|---|---|---|---|---|
| A1 | Recipients per message via the **Gmail API** | **100** (Workspace admin doc); the API quota page says 500 | Block at **500** (`WORKSPACE_RECIPIENTS_PER_MESSAGE`) | Yes. **Likely bug:** 101–500 recipients passes our check, then Gmail refuses it. Verify against the fake/real API and lower it to 100 if confirmed. |
| A2 | Messages per rolling 24 h | 2,000 paid Workspace · **500 trial** · 500 personal @gmail.com | Block at 2,000 for every account | Yes. It must be per account type, or trial/@gmail.com users get locked out at 500 before we warn them. |
| A3 | External recipients per 24 h | 3,000 (500 trial) | Block at 3,000 | Yes, with the same account-type fix. |
| A4 | Message size | 25 MB | Refused at upload (`MESSAGE_LIMIT_BYTES`) | Yes, as it works today. |
| A5 | Blocked file types (.exe, .js, …) | Gmail list | Hard block | Yes. |
| A6 | API rate (`messages.send` = 100 units, 6,000 units/min/user, so about 60 sends/min) | Transient | Retry with backoff | Yes. Already handled after accept. |
| A7 | OAuth revoked | n/a | Fails after accept → Reconnect | Yes. Also check **before** the click (we know the mailbox state). |

Hitting A1–A3 has a real cost: Google suspends sending for up to 24 hours. So these should be stopped *before* the click, not left for Gmail to reject.

### B. Receiver and reputation rules (soft; they hurt deliverability, not the send itself)

| # | Rule | Today | Respect? |
|---|---|---|---|
| B1 | DMARC enforcing + SPF and DKIM both failing | Hard block | Yes. Mail would be rejected anyway. |
| B2 | Recipient hard-bounced before (suppressed) | Hard block | Yes, but show it **on the recipient chip** as soon as it's added, not at click. |
| B3 | Recipient domain has no MX/A | Confirm dialog | Yes (often a typo). Show it on the chip. |
| B4 | Web Risk unsafe link | Confirm dialog | Yes. |
| B5 | Shortener, mismatched link, hidden text, fake "Re:", many recipients, recent policy rejections | Warning + "Send again" | Advise only. Never block. |
| B6 | Bulk-sender rules (5,000+/day to Gmail: one-click unsubscribe, spam < 0.3%) | Postmaster card in Sending health | Show in Settings only. One-to-one mail never reaches this, so it doesn't belong in the composer. |

### C. Our own policies (nobody external requires these)

| # | Policy | Today | Respect? |
|---|---|---|---|
| C1 | **Warm-up**: cap on new contacts per day for 6 weeks | Opt-in since #45; holds over-budget sends | Only if the user turned it on. Google publishes **no** warm-up procedure. It's an outbound/cold-email practice (Instantly, Smartlead) for inboxes sending volume. For a person writing their own email, holding a Send costs more than it saves. |
| C2 | Undo window | 5 s, with an undo toast | Yes. It's the expected "Undo send" (Gmail, Superhuman 10 s). |
| C3 | Send later | Only when the user picks a time | Yes. That's an explicit choice. |

## How other products show it

- **Gmail / Outlook:** the button only does something other than send when you chose that. You pick *Schedule send* from the menu next to Send, the message moves to *Scheduled* (Gmail) or *Drafts/Outbox* (Outlook), and you can **Send now** from there. Neither silently delays a Send.
- **Superhuman:** Send means send after a 10 s undo. *Instant Send* skips the delay, *Send later* is explicit, and *Smart Send* **replaces the Send later button** when it has a suggestion. The suggestion is a visible alternative; it never changes what Send does.
- **Instantly / Apollo (outbound tools):** daily limits, sending windows and ramp-up only apply to **campaigns**, configured up front and shown as a queue with times. Replies from their inbox ("Unibox") send immediately unless you choose Send later.

The pattern: **policy pacing belongs to bulk/campaign sends set up in advance. A person's Send button stays literal, and any change in what it does is visible beforehand.**

## Options for showing a limit that applies (e.g. warm-up is on and today's budget is used up)

1. **Toast after the click** (today, plus #44's Send now). The surprise happens first and the fix comes second. ✗
2. **Dialog on click:** "Today's warm-up limit is reached. Schedule for Tue 9:00 AM / Send now / Cancel." Explicit, but it's a modal on every over-budget send, and you still only find out after you've decided to send. Acceptable as a fallback.
3. **Relabel the button before the click.** The composer knows the slot while you write:
   - the main button reads **"Send Tue 9:00 AM"** with a clock icon;
   - a notice above the box reads "Warm-up: 20 of 20 new contacts today. This goes out Tue 9:00 AM. **Send now** · Warm-up settings";
   - the Send ▾ menu offers **Send now** (also ⌘⇧↵).

   Nothing surprises you, the override is one click, and it follows Gmail/Superhuman's "the button names the action" pattern. ✓ **Recommended.**
4. **Advise only:** send anyway, and show "You're past today's warm-up pace" in the notice. This keeps Send literal and treats warm-up as guidance. It's a good alternative to (3), and simpler. See question 1.

For the hard limits (A1–A3, B1–B2) the same idea applies with a different outcome: **disable Send before the click**, with the reason and the fix in the notice, e.g. "Gmail allows 100 recipients per message (you have 140). Move some to a second email." The current dialogs for overridable checks (B3, B4) can stay, but should also appear as soon as they're known.

## Design

### 1. Contract: the server never holds a send the user didn't see

The send request carries what the button showed:

```ts
// compose/reply send payload
expect: { _tag: "Now" } | { _tag: "At"; sendAt: Date }
```

`SendGuard.review` compares this with the slot it computes:
- if they match, accept;
- if the server would hold but the client expected `Now` (budget filled from another tab, clock moved past 5 PM, …), fail with **`SendSlotChanged { slot }`** instead of scheduling;
- the client then updates the button and notice, and the user clicks again.

`expect: At` with the user's own Send later keeps working as today. **Send now** from the composer or the toast sends `expect: Now` plus `override: "warm_up"`, so the guard skips the ramp for this one message.

This is the actual fix. Everything below is presentation.

### 2. A preflight while composing (`useSendPreflight`)

- Calls the existing verdict endpoint, debounced (about 400 ms), when **recipients, sender or attachments** change. Body text doesn't trigger it, because link checks need Web Risk/DNS and are cheap enough at click.
- Returns `{ blocks, warnings, slot }`, cached with TanStack Query keyed by `(account, recipients, attachments)`.
- `useSendGate.review` at click reuses the cached preflight when the key matches, so a click doesn't wait for a new round trip.
- Fails open: if preflight errors, the button stays "Send" and the click-time check plus the server guard (step 1) still protect the send.

### 3. Presentation in the composer (fits the composer plan in #42)

- `Composer.Send` gets a single `label` from a pure `sendButtonView(preflight, sendLater)`:
  - `Send`;
  - `Send Tue 9:00 AM` (warm-up hold or the user's Send later);
  - disabled `Send` with a reason (hard block).
- `Composer.Notice` (the top-edge slot) shows the one most important notice: hard block, then hold, then warnings. Each notice has its fix action (Remove recipient, Send now, Open Sending health).
- **Recipient chips** get `warning` / `blocked` states for B2/B3 as soon as the address resolves.
- The **zero layout shift** rules apply: the notice slot animates height with the existing `Collapse`, and the button keeps a fixed minimum width so its label can change without moving the toolbar.

### 4. After the click

- Toast copy matches the button. A held send reads "Scheduled for Tue 9:00 AM · warm-up", with **Send now** and View.
- The **Scheduled** list marks warm-up holds ("Held by warm-up") with an inline **Send now**, like Gmail's Scheduled folder and Outlook's Outbox.

### 5. Settings

- Sending health → Warm-up: the switch (off by default). When on, it shows "Sends past today's limit wait for the next working morning; you can always Send now." If we pick option 4, the switch reads "Remind me" instead of "Hold".
- **Sending limits** card: today's usage against A2/A3, sized for the account type ("312 of 2,000 messages in the last 24 h"), so you see the limit coming.

## Work, in order

1. **Correctness:** the `expect` contract plus `SendSlotChanged`, and `override` for Send now (server + client). Fix A1 (100 recipients, after verifying) and A2/A3 per account type (trial / personal / Workspace).
2. **Preflight + button label + notice** for holds and hard blocks. Cover `sendButtonView` with unit tests, and add an e2e: warm-up on → over budget → the button reads "Send … 9:00 AM" before the click → Send now sends.
3. **Recipient chip states** (B2/B3) and an early reconnect check (A7).
4. **Scheduled list** reasons + Send now, and the Sending limits usage card.

## Questions for Charlie

1. **Warm-up when it's on:** should it hold with a visible relabel (option 3), or only advise and always send (option 4)? I lean towards (4) for a personal mailbox and (3) only as an explicit "outbound pacing" mode.
2. **Warnings (B5):** keep "press Send again to send anyway", or show them before the click and let one Send go through?
