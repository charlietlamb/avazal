import type { Scenario } from "./scenarios-draft";

type Draft = Parameters<Scenario>[0];

const finish =
  (end: "merged" | "closed") =>
  (
    { pull }: Pick<Draft, "pull">,
    repo: string,
    number: number,
    title: string
  ) =>
    pull(repo, number, title, undefined, end);

const merged = finish("merged");
const closed = finish("closed");

export const holdoutWorkflow = {
  "sibling/refund-status": (draft) => {
    const { link, post, pull, ticket, work } = draft;
    const task = ticket(
      "RTN-208",
      "Refund status stays pending after the money has landed"
    );
    const poller = merged(
      draft,
      "returns",
      311,
      "Poll the processor for refunds stuck in pending"
    );
    const client = pull(
      "returns",
      314,
      "Render settled refunds as completed in the mobile list"
    );
    const lookalike = merged(
      draft,
      "returns",
      316,
      "Round refund amounts to the currency minor unit"
    );
    const report = post(
      "returns-support",
      "Our admin page says the refund is complete, but the customer's phone app still tells them it's processing.",
      { by: "wen" }
    );
    const item = work([task, ...poller, ...client, report]);
    link(poller[0], "implements", task, item, "paraphrase");
    link(client[0], "implements", task, item, "paraphrase");
    link(report, "discusses", client[0], item, "paraphrase");
    link(report, "discusses", task, item, "paraphrase");
    work(lookalike, "same-repo-lookalike");
  },
  "sibling/seat-hold": (draft) => {
    const { link, post, pull, ticket, work } = draft;
    const task = ticket(
      "SEAT-77",
      "Held seats are released while the buyer is still paying"
    );
    const typing = merged(
      draft,
      "seating",
      204,
      "Extend a seat hold once the buyer starts entering payment details"
    );
    const accessible = pull(
      "seating",
      207,
      "Lengthen the default hold for wheelchair-accessible seats"
    );
    const countdown = pull(
      "seating",
      209,
      "Show a hold countdown on the seat map"
    );
    const report = post(
      "box-office",
      "A buyer needing accessible seating lost her spots after a few minutes, even though she was still filling in the form.",
      { by: "joss" }
    );
    const item = work([task, ...typing, ...accessible, report]);
    link(typing[0], "implements", task, item, "paraphrase");
    link(accessible[0], "implements", task, item, "paraphrase");
    link(report, "discusses", accessible[0], item, "paraphrase");
    work(countdown, "shared-vocabulary");
  },
  "sibling/transcript-redaction": (draft) => {
    const { link, post, pull, ticket, work } = draft;
    const task = ticket(
      "REC-31",
      "Redact spoken card numbers from call transcripts"
    );
    const stored = merged(
      draft,
      "recordings",
      88,
      "Mask long digit runs in stored transcripts"
    );
    const snippets = pull(
      "recordings",
      91,
      "Mask long digit runs in transcript search snippets"
    );
    const labels = merged(
      draft,
      "recordings",
      93,
      "Add speaker labels to call transcripts"
    );
    const report = post(
      "compliance",
      "Someone found a customer's full card number sitting readable in a call transcript. We have to scrub that everywhere it appears.",
      { by: "dalia" }
    );
    const exported = pull(
      "recordings",
      96,
      "Mask long digit runs in transcript exports"
    );
    const item = work([task, ...stored, ...snippets, ...exported, report]);
    link(stored[0], "implements", task, item, "paraphrase");
    link(snippets[0], "implements", task, item, "paraphrase");
    link(exported[0], "implements", task, item, "paraphrase");
    link(report, "discusses", task, item, "paraphrase");
    work(labels, "same-repo-lookalike");
  },
  "revert/pickup-window": (draft) => {
    const { link, post, pull, work } = draft;
    const business = merged(
      draft,
      "lockers",
      139,
      "Extend business account locker reservations over weekends"
    );
    const feature = merged(
      draft,
      "lockers",
      142,
      "Extend parcel pickup window over weekends"
    );
    const request = post(
      "ops-floor",
      "We should pull back the longer weekend pickup. Parcels sit in the units until Monday and nothing new fits.",
      { by: "tamsin" }
    );
    const rollback = pull(
      "lockers",
      148,
      "Revert the weekend pickup extension",
      "Undoes the longer pickup window; units stayed full all weekend."
    );
    const item = work([...feature, request, ...rollback]);
    link(request, "discusses", feature[0], item, "paraphrase");
    link(rollback[0], "refs", feature[0], item, "paraphrase");
    work(business, "same-repo-lookalike");
  },
  "revert/bundled-pushes": (draft) => {
    const { link, post, pull, work } = draft;
    const older = merged(
      draft,
      "pushes",
      61,
      "Revert quiet-hours suppression for alerts"
    );
    const original = merged(
      draft,
      "pushes",
      87,
      "Bundle low-priority push notifications hourly"
    );
    const rollback = pull(
      "pushes",
      93,
      "Revert hourly notification bundling",
      "Order updates need to arrive immediately. Restores per-event delivery."
    );
    const request = post(
      "mobile",
      "Please get that hourly batching out of production. Nobody hears about their delivery until it's far too late.",
      { by: "keren" }
    );
    const item = work([...original, ...rollback, request]);
    link(rollback[0], "refs", original[0], item, "paraphrase");
    link(request, "discusses", rollback[0], item, "paraphrase");
    work(older, "unrelated-revert");
  },
  "revert/rounding-recovery": (draft) => {
    const { link, post, work } = draft;
    const taxes = merged(
      draft,
      "billing",
      198,
      "Round tax amounts per jurisdiction"
    );
    const original = merged(
      draft,
      "billing",
      204,
      "Round each invoice line to the currency minor unit"
    );
    const rollback = merged(
      draft,
      "billing",
      211,
      "Revert line-level invoice rounding"
    );
    const recovery = post(
      "finance-ops",
      "Since the rollback, invoice totals and the tax lines agree again. We can close the month.",
      { by: "bram" }
    );
    const item = work([...original, ...rollback, recovery]);
    link(rollback[0], "refs", original[0], item, "paraphrase");
    link(recovery, "discusses", original[0], item, "paraphrase");
    work(taxes, "same-repo-lookalike");
  },
  "deploy/fare-release": (draft) => {
    const { link, post, touch, work } = draft;
    const surcharge = merged(
      draft,
      "fares",
      55,
      "Add a night surcharge to metered fares"
    );
    const airport = merged(
      draft,
      "fares",
      58,
      "Cap airport trips at the posted flat rate"
    );
    const rejected = closed(
      draft,
      "fares",
      59,
      "Cap airport trips at the zone maximum"
    );
    const release = post(
      "releases",
      "Fares went to production a few minutes ago: the after-midnight surcharge on metered trips and the flat airport rate.",
      { by: "marek" }
    );
    const request = post(
      "driver-support",
      "Can we roll back the night surcharge that just shipped? Rides that end around dawn show fares that look far too high.",
      { by: "isla" }
    );
    const later = merged(
      draft,
      "fares",
      61,
      "Cap airport trips for prebooked rides"
    );
    const night = work([...surcharge, request]);
    link(request, "discusses", surcharge[0], night, "paraphrase");
    touch(release, "deploy", [
      [surcharge[0], night, "paraphrase"],
      [airport[0], work(airport), "paraphrase"],
    ]);
    work(rejected, "closed-unmerged");
    work(later, "merged-after-deploy");
  },
  "deploy/loan-reminders": (draft) => {
    const { link, post, touch, work } = draft;
    const holds = merged(
      draft,
      "loans",
      301,
      "Block renewals when another member has a hold"
    );
    const language = merged(
      draft,
      "loans",
      305,
      "Send overdue reminders in the member's language"
    );
    const grace = merged(
      draft,
      "loans",
      309,
      "Add a grace period before the first overdue reminder"
    );
    const rejected = closed(
      draft,
      "loans",
      306,
      "Send overdue reminders in the branch language"
    );
    const release = post(
      "branch-systems",
      "The branch systems release is out. Renewals respect holds, overdue reminders follow each member's language setting, and there's a short grace period before the first one.",
      { by: "odile" }
    );
    const request = post(
      "front-desk",
      "Roll back the reminder language switch that just went out. Members are getting two languages in the same message.",
      { by: "pavel" }
    );
    const later = merged(
      draft,
      "loans",
      312,
      "Send overdue reminders in the member's language on printed slips"
    );
    const switched = work([...language, request]);
    link(request, "discusses", language[0], switched, "paraphrase");
    touch(release, "deploy", [
      [holds[0], work(holds), "paraphrase"],
      [language[0], switched, "paraphrase"],
      [grace[0], work(grace), "paraphrase"],
    ]);
    work(rejected, "closed-unmerged");
    work(later, "merged-after-deploy");
  },
  "deploy/artwork-resize": (draft) => {
    const { link, post, touch, work } = draft;
    const artwork = merged(
      draft,
      "feeds",
      410,
      "Resize episode artwork to the directory limits"
    );
    const redirects = merged(
      draft,
      "feeds",
      416,
      "Follow redirects for shows that moved hosts"
    );
    const rejected = closed(
      draft,
      "feeds",
      417,
      "Resize episode artwork when it is uploaded"
    );
    const release = post(
      "publishing",
      "Production now has the artwork resizing and the redirect handling for shows that changed hosts.",
      { by: "sunniva" }
    );
    const request = post(
      "listener-care",
      "Can someone revert the artwork resize that just shipped? Cover images are cropped into squares in the apps.",
      { by: "taavi" }
    );
    const later = merged(
      draft,
      "feeds",
      421,
      "Detect redirect loops between moved shows"
    );
    const resized = work([...artwork, request]);
    link(request, "discusses", artwork[0], resized, "paraphrase");
    touch(release, "deploy", [
      [artwork[0], resized, "paraphrase"],
      [redirects[0], work(redirects), "paraphrase"],
    ]);
    work(rejected, "closed-unmerged");
    work(later, "merged-after-deploy");
  },
  "incident/sms-outage": (draft) => {
    const { link, post, pull, ticket, work } = draft;
    const receipts = merged(
      draft,
      "sms-codes",
      118,
      "Add delivery receipts to SMS logs"
    );
    const rotation = merged(
      draft,
      "sms-codes",
      120,
      "Rotate gateway credentials on a schedule"
    );
    const page = post(
      "on-call",
      "Alert: sign-in text codes are not being delivered, the gateway answers with auth errors.",
      { by: "pager", benchContextOnly: true }
    );
    const incident = ticket("OTP-90", "Incident: sign-in texts not delivered");
    const symptom = post(
      "incident-room",
      "Customers can't get past the sign-in screen. No text ever arrives.",
      { root: page, by: "nadia" }
    );
    const mitigation = pull(
      "sms-codes",
      124,
      "Fall back to the backup gateway when the primary rejects credentials"
    );
    const rollout = post(
      "incident-room",
      "Traffic moves to the backup carrier route whenever the main one refuses us. Rolling that out now.",
      { root: page, by: "oren" }
    );
    const trigger = post(
      "incident-room",
      "This began right after the scheduled secret refresh went live, so the new credentials never reached the gateway.",
      { root: page, by: "nadia" }
    );
    const followUp = ticket(
      "OTP-96",
      "Alert before gateway credentials expire"
    );
    const item = work([page, incident, symptom, ...mitigation, rollout]);
    link(symptom, "discusses", incident, item, "paraphrase");
    link(mitigation[0], "implements", incident, item, "paraphrase");
    link(rollout, "discusses", mitigation[0], item, "paraphrase");
    link(
      trigger,
      "discusses",
      rotation[0],
      work([...rotation, trigger]),
      "paraphrase"
    );
    work(receipts, "same-repo-lookalike");
    work([followUp], "post-incident-follow-up");
  },
  "incident/double-payouts": (draft) => {
    const { link, post, pull, ticket, work } = draft;
    const portal = merged(
      draft,
      "payouts",
      229,
      "Show payout status in the vendor portal"
    );
    const retries = merged(
      draft,
      "payouts",
      233,
      "Retry failed payout batches automatically"
    );
    const page = post(
      "finance-ops",
      "Finance reports vendors paid twice in this morning's run.",
      { by: "pager", benchContextOnly: true }
    );
    const incident = ticket(
      "PAY-212",
      "Incident: duplicate vendor payouts in the morning run",
      "Started after failed batches began retrying on their own."
    );
    const symptom = post(
      "finance-ops",
      "Several vendors say the transfer landed twice. Finance needs to know how many are affected.",
      { by: "imre" }
    );
    const mitigation = pull(
      "payouts",
      238,
      "Add a switch to pause the payout job"
    );
    const paused = post(
      "incident-room",
      "The payout run is paused until we can stop the repeats. Flipping the new off switch now.",
      { by: "lise" }
    );
    const logistics = post(
      "incident-room",
      "Postmortem is Thursday morning, please bring your timelines.",
      { by: "lise" }
    );
    const guard = pull(
      "payouts",
      244,
      "Skip retrying batches the processor already accepted"
    );
    const item = work([
      page,
      incident,
      symptom,
      ...retries,
      ...mitigation,
      paused,
    ]);
    link(incident, "refs", retries[0], item, "paraphrase");
    link(symptom, "discusses", incident, item, "paraphrase");
    link(mitigation[0], "implements", incident, item, "paraphrase");
    link(paused, "discusses", mitigation[0], item, "paraphrase");
    work(portal, "same-repo-lookalike");
    work([logistics], "incident-logistics");
    work(guard, "post-incident-follow-up");
  },
  "incident/upload-stall": (draft) => {
    const { link, post, pull, ticket, work } = draft;
    const progress = merged(
      draft,
      "photo-uploads",
      74,
      "Show upload progress as a percentage"
    );
    const resize = merged(
      draft,
      "photo-uploads",
      77,
      "Resize photos while they upload"
    );
    const page = post(
      "on-call",
      "Alert: upload workers are restarting every few minutes.",
      { by: "pager", benchContextOnly: true }
    );
    const hypothesis = post(
      "incident-room",
      "I think the new resize step is what's eating the workers' memory. They die right around the large files.",
      { root: page, by: "ines" }
    );
    const incident = ticket(
      "UPL-61",
      "Incident: photo uploads freeze near the end"
    );
    const symptom = post(
      "support",
      "Customers say their photos get stuck close to the finish and then start over.",
      { by: "corin" }
    );
    const mitigation = pull(
      "photo-uploads",
      81,
      "Skip resizing for files above the memory limit"
    );
    const rollout = post(
      "incident-room",
      "Big files bypass the resizer for now so the workers stop dying. It goes out with the next deploy.",
      { root: page, by: "ines" }
    );
    const followUp = ticket(
      "UPL-66",
      "Move image resizing to its own worker pool"
    );
    const item = work([page, incident, symptom, ...mitigation, rollout]);
    link(
      hypothesis,
      "discusses",
      resize[0],
      work([...resize, hypothesis]),
      "paraphrase"
    );
    link(symptom, "discusses", incident, item, "paraphrase");
    link(mitigation[0], "implements", incident, item, "paraphrase");
    link(rollout, "discusses", mitigation[0], item, "paraphrase");
    work(progress, "same-repo-lookalike");
    work([followUp], "post-incident-follow-up");
  },
  "decoy/all-green": (draft) => {
    const { link, post, pull, ticket, work } = draft;
    const task = ticket(
      "GIFT-18",
      "Gift card balance shows zero after a partial redemption"
    );
    const fix = merged(
      draft,
      "giftcards",
      91,
      "Recalculate the balance after a partial redemption"
    );
    const emails = merged(
      draft,
      "giftcards",
      93,
      "Add the expiry date to gift card emails"
    );
    const status = post("releases", "All green now, nothing left on my side.", {
      by: "ravi",
    });
    const thanks = post("releases", "Thanks everyone, looks fine from here.", {
      by: "leona",
    });
    const later = pull(
      "giftcards",
      96,
      "Show the remaining balance after a partial redemption"
    );
    link(fix[0], "implements", task, work([task, ...fix]), "paraphrase");
    work(emails, "same-repo-recent-merge");
    work([status, thanks], "vague-status");
    work(later, "posted-after-message");
  },
  "decoy/other-surface": (draft) => {
    const { link, post, ticket, work } = draft;
    const task = ticket("SHEL-40", "Prevent double-booked vet visits");
    const fix = merged(
      draft,
      "adoptions",
      52,
      "Lock vet appointment slots while a booking is in progress"
    );
    const history = merged(
      draft,
      "adoptions",
      55,
      "Show vet visit history on the animal page"
    );
    const donors = post(
      "volunteers",
      "The thank-you page counts every visit twice, so the donor totals look inflated.",
      { by: "mina" }
    );
    const board = post(
      "volunteers",
      "The kennel board is showing last week's feeding schedule again.",
      { by: "mina" }
    );
    link(fix[0], "implements", task, work([task, ...fix]), "paraphrase");
    work(history, "shared-vocabulary");
    work([donors, board], "different-surface");
  },
  "decoy/office-chatter": (draft) => {
    const { link, post, ticket, work } = draft;
    const task = ticket("BOX-33", "Skipped boxes still get charged");
    const fix = merged(
      draft,
      "boxes",
      140,
      "Skip the next shipment charge when a subscriber pauses"
    );
    const date = merged(
      draft,
      "boxes",
      137,
      "Show the next box date on the pause screen"
    );
    const tape = post(
      "watercooler",
      "Who's bringing the packing tape and the snacks for the box wrapping party on Friday?",
      { by: "jules" }
    );
    const lunch = post(
      "watercooler",
      "I'm pausing the afternoon to grab a late lunch if anyone wants noodles.",
      { by: "jules" }
    );
    link(fix[0], "implements", task, work([task, ...fix]), "paraphrase");
    work(date, "same-repo-recent-merge");
    work([tape, lunch], "office-chatter");
  },
  "decoy/negated": (draft) => {
    const { link, post, ticket, work } = draft;
    const task = ticket("PLAN-27", "Renewal reminder emails go out twice");
    const fix = merged(draft, "plans", 66, "Deduplicate renewal reminder jobs");
    const retries = merged(
      draft,
      "plans",
      70,
      "Retry renewal charges after soft declines"
    );
    const different = post(
      "support-chat",
      "Not the double reminder emails again. This one is different: subscribers can't open the plan picker at all.",
      { by: "hana" }
    );
    const checked = post(
      "support-chat",
      "That isn't the card retry work either, I checked the logs.",
      { by: "hana" }
    );
    link(fix[0], "implements", task, work([task, ...fix]), "paraphrase");
    work(retries, "same-repo-recent-merge");
    work([different, checked], "negated-reference");
  },
  "id-control/pr-url": (draft) => {
    const { link, post, work } = draft;
    const dock = merged(
      draft,
      "bikeshare",
      29,
      "Show dock occupancy on the map"
    );
    const handshake = merged(
      draft,
      "bikeshare",
      33,
      "Retry the dock handshake before failing an unlock"
    );
    const question = post(
      "field-ops",
      `Is ${handshake[0].input.url} what's behind the stuck unlock reports?`,
      { by: "hedda" }
    );
    link(
      question,
      "discusses",
      handshake[0],
      work([...handshake, question]),
      "url"
    );
    work(dock, "same-repo-lookalike");
  },
  "id-control/ticket-key": (draft) => {
    const { link, post, pull, ticket, work } = draft;
    const task = ticket(
      "SCOOT-18",
      "Unlock times out when the cell signal is weak"
    );
    const pricing = merged(
      draft,
      "scooters",
      38,
      "Cache pricing for offline starts"
    );
    const tokens = pull(
      "scooters",
      41,
      "Cache unlock tokens for offline starts"
    );
    const status = post(
      "fleet",
      "SCOOT-18 is the weak-signal one, right? Holding it until the token caching lands.",
      { by: "yusuf" }
    );
    const item = work([task, ...tokens, status]);
    link(tokens[0], "implements", task, item, "paraphrase");
    link(status, "discusses", task, item, "key");
    work(pricing, "same-repo-lookalike");
  },
  "id-control/ambiguous-number": (draft) => {
    const { link, post, pull, ticket, work } = draft;
    const task = ticket("HOOK-12", "Webhook retries overwhelm the receiver");
    const batching = pull(
      "gateway",
      58,
      "Limit batch size for webhook retries"
    );
    const dashboard = pull(
      "console",
      58,
      "Show webhook retry counts in the dashboard"
    );
    const lookalike = pull(
      "gateway",
      61,
      "Limit batch size for webhook deliveries"
    );
    const context = post(
      "eng-chat",
      "Both the gateway and the console had changes queued for last night's build.",
      { by: "gita", benchContextOnly: true }
    );
    const question = post("eng-chat", "Did #58 make it into the build?", {
      by: "gita",
    });
    link(
      batching[0],
      "implements",
      task,
      work([task, ...batching, context]),
      "paraphrase"
    );
    work(dashboard, "same-number");
    work(lookalike, "same-repo-lookalike");
    work([question], "ambiguous-number");
  },
} satisfies Record<string, Scenario>;
