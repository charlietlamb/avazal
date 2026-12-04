export const scenarios = [
  {
    domain: "Rail reservations",
    primary: "Preserve wheelchair spaces when a train is rebooked",
    sibling: "Show wheelchair spaces on the replacement journey receipt",
    distraction: "Keep bicycle reservations when a train is rebooked",
    root: "Can someone review the PR that carries wheelchair spaces over when we rebook a train? I added a case where the original service is cancelled.",
    reply: "Tried it through the desk flow too. Looks good from here.",
    paraphrase:
      "On the transfer patch: does the new service inherit the accessible spot even when the old booking had no ordinary seat attached?",
    subjectChange:
      "Switching topics: can the bicycle reservation carryover PR wait until we've tested a replacement train with no bike rack?",
    offTopic: "The kettle in the break room is back, by the way.",
    observation:
      "For the accessible rebooking rollout we split the actual space transfer from the receipt change. The desk team needs to sign off on both.",
  },
  {
    domain: "Museum collections",
    primary:
      "Keep public artwork captions unchanged when applying catalog edits",
    sibling:
      "Preview the current public caption next to the pending catalog edit",
    distraction: "Refresh gallery wall labels after a catalog edit",
    root: "Morning! Bulk apply no longer overwrites public artwork captions when catalog edits go through. I pushed the tests to the same PR if anyone wants to take another look.",
    reply: "Yep, I checked the batch case.",
    paraphrase:
      "I left a note on the write-path diff: the existing visitor-facing description shouldn't be overwritten when a registrar saves the corrected attribution.",
    subjectChange:
      "Separate issue: the gallery wall label refresh PR should skip labels the print team has already queued.",
    offTopic: "Does anyone have a spare USB-C charger upstairs?",
    observation:
      "Collections agreed to freeze the text visitors already see. We can still show editors a before-and-after preview of the unpublished change.",
  },
  {
    domain: "Warehouse receiving",
    primary: "Deduplicate carton scans across offline receiving uploads",
    sibling:
      "Show duplicate carton scans in the receiving reconciliation report",
    distraction: "Deduplicate pallet scans at outbound loading bays",
    root: "Review would help on the offline receiving PR to deduplicate carton scans. I included a fixture from two handhelds syncing the same label.",
    reply: "I can take a look after lunch.",
    paraphrase:
      "The upload diff looks right for two scanners catching up after a dead zone. I'd add a check that the second sighting doesn't bump the number of boxes on hand.",
    subjectChange:
      "Different issue: the outbound pallet scan dedupe PR needs a test for when a load moves to another bay.",
    offTopic: "Is the lunch truck coming on Thursday or Friday this week?",
    observation:
      "Receiving agreed that a rescan must never increase stock, but the reconciliation report should still show the operator why it was ignored.",
  },
  {
    domain: "Payroll calendar",
    primary: "Use the pay group's local date for overnight time entries",
    sibling: "Display local payroll dates in overnight timesheet previews",
    distraction: "Use the pay group's local date for scheduled payslip emails",
    root: "The PR to use the pay group's local date for overnight time entries is ready. Can payroll QA check a shift that ends the next morning?",
    reply: "I'll run that one before stand-up.",
    paraphrase:
      "Could the entry-writing patch get a test where headquarters has rolled into tomorrow but the employee's late shift still belongs to today?",
    subjectChange:
      "Switching topics: the scheduled payslip email PR needs a check that staff don't get tomorrow's notice before midnight in their pay group's timezone.",
    offTopic: "There's leftover birthday cake on the second floor.",
    observation:
      "We agreed overnight entries should be assigned by the team's payroll calendar. Managers need to see that same assignment in the preview before signing off.",
  },
  {
    domain: "Public library loans",
    primary: "Pause automatic renewals when a physical copy has a hold",
    sibling: "Explain paused automatic renewals in the borrower's activity log",
    distraction:
      "Pause digital loan reminders while an audiobook is checked out",
    root: "The patch to pause automatic renewals when a physical copy has a hold is up. Could someone review what happens if the hold arrives just before the nightly job?",
    reply: "That timing case works on my branch.",
    paraphrase:
      "On the checkout job diff, can a queued reader stop the due date from being pushed back even if the current borrower still has extensions left?",
    subjectChange:
      "Separate topic: could we hold the digital loan reminder PR until we've checked a borrower with two audiobooks out?",
    offTopic: "I can water the plants this weekend if nobody else is in.",
    observation:
      "Circulation wants the hold queue to win over unattended extensions, and wants borrowers to see why the extra time was never granted.",
  },
  {
    domain: "Industrial telemetry",
    primary: "Ignore stale probe readings after a sensor reconnects",
    sibling: "Mark stale readings in the sensor reconnect timeline",
    distraction: "Restore alert subscriptions after a gateway reconnects",
    root: "Could someone review the PR that ignores stale probe readings after a sensor reconnects? There's a replay from an intermittent freezer probe in the tests.",
    reply: "Replayed it here. No spike this time.",
    paraphrase:
      "Can we cover one more case in the ingest patch? An instrument comes back online and sends yesterday's temperature after a fresh sample has already arrived.",
    subjectChange:
      "Switching topics: the gateway reconnect PR that restores alert subscriptions looks ready, except for the mute state case.",
    offTopic: "Anyone know where the folding tables went?",
    observation:
      "Ops wants delayed samples visible in the reconnect timeline for diagnosis but excluded from the current temperature reading.",
  },
  {
    domain: "Course enrollment",
    primary: "Reserve waitlisted course seats until an offer expires",
    sibling: "Show the waitlist offer deadline in the student portal",
    distraction: "Reserve exam seating until a booking deposit expires",
    root: "The PR to reserve waitlisted course seats until an offer expires is ready for another pass. Please look at the last-seat case with two students in the queue.",
    reply: "The second person can't take it now. Nice.",
    paraphrase:
      "One question on the allocator diff: can walk-in registration grab that spot while the first person still has time to accept their invitation?",
    subjectChange:
      "Separate note: for the exam seating deposit PR, can we release both seats together when a group booking expires?",
    offTopic: "The front entrance will be locked during the fire drill.",
    observation:
      "Registrar confirmed that a student needs the full window to accept a seat. The portal should show the same cutoff the allocator uses.",
  },
  {
    domain: "Photo editing",
    primary: "Preserve crop boundaries when reopening a rotated image",
    sibling: "Draw the restored crop overlay for rotated images",
    distraction: "Preserve export dimensions when rotating a contact sheet",
    root: "Picking this back up after yesterday's demo: the PR now preserves crop boundaries when you reopen a rotated image. The off-center screenshot on the diff shows the old and new result.",
    reply: "Works with the tall sample too.",
    paraphrase:
      "I think the document-loading diff needs one more check: turn a portrait sideways, trim from just one edge, close it, then verify the saved rectangle lands on the same pixels.",
    subjectChange:
      "Switching topics: the contact sheet export dimensions PR should cover a landscape page on a portrait printer.",
    offTopic: "Did someone leave a blue mug in the meeting room?",
    observation:
      "Design asked us to restore the actual editing rectangle first. The on-screen outline can use the stored coordinates once they're reliable.",
  },
  {
    domain: "Payment reconciliation",
    primary: "Exclude reversed transfers from payout totals",
    sibling: "Show reversed transfers separately in payout statements",
    distraction: "Exclude disputed card payments from reserve totals",
    root: "Please review the PR that excludes reversed transfers from payout totals. I added a case where the reversal arrives during the next settlement.",
    reply: "The net figure lines up now.",
    paraphrase:
      "Left a question on the calculator diff: if a bank sends a transfer back after the first settlement has closed, do we leave it out of the next amount owed to the merchant?",
    subjectChange:
      "Separate issue: on the reserve total PR, can we check what happens when a card dispute is withdrawn?",
    offTopic: "I'm bringing oranges from the garden tomorrow.",
    observation:
      "Finance wants a cancelled transfer listed for audit, but the amount payable to the merchant must never treat it as money earned.",
  },
  {
    domain: "Home delivery",
    primary: "Keep apartment access notes when rescheduling deliveries",
    sibling:
      "Show carried-over apartment access notes on the courier itinerary",
    distraction: "Keep delivery window preferences when moving a subscription",
    root: "Heads-up for dispatch QA: the rescheduling PR now keeps apartment access notes. I moved a stop with a gate code to tomorrow to check it.",
    reply: "I get the expected result on a second move too.",
    paraphrase:
      "In the reschedule endpoint diff, can we test that the buzzer directions survive a date change even when the address isn't included in the request?",
    subjectChange:
      "Different topic: the subscription move PR that keeps delivery window preferences needs a test for addresses outside the afternoon route.",
    offTopic: "I'll bring a pack of cards for the train ride.",
    observation:
      "Dispatch asked us to carry entry directions with the booking. The route view also needs to surface them so a driver doesn't have to call support.",
  },
  {
    domain: "Farm irrigation",
    primary: "Skip irrigation cycles when a rain delay is active",
    sibling: "Explain rain-delayed irrigation cycles in the run history",
    distraction: "Skip fertilizer dosing when a tank is empty",
    root: "The PR to skip irrigation cycles during an active rain delay is up. Could someone check the schedule that crosses midnight?",
    reply: "Nothing started this morning. That's what we wanted.",
    paraphrase:
      "On the scheduler diff, can we check that the valves stay shut if a shower pauses the system just before the next planned run?",
    subjectChange:
      "Switching topics: for the fertilizer dosing PR, let's check whether an empty tank reading from yesterday should still block today's dose.",
    offTopic: "The air conditioning in the small office is finally working.",
    observation:
      "The grower asked us not to open valves during a weather pause and to record that choice, so a skipped run doesn't look like a pump failure.",
  },
  {
    domain: "Meeting transcription",
    primary: "Keep speaker corrections when a transcript is regenerated",
    sibling: "Highlight preserved speaker corrections in transcript review",
    distraction: "Keep caption line breaks when exporting a transcript",
    root: "Looking for a review on the regeneration patch that keeps speaker corrections. Can you try rerunning a recording with two people named Alex?",
    reply: "Just tried it on yesterday's recording. Still right.",
    paraphrase:
      "In the rebuild diff, can we preserve the names an editor assigned to individual turns even if the second recognition pass groups the voices differently?",
    subjectChange:
      "Separate topic: the transcript export PR needs to preserve hard caption line breaks even when the next line starts with punctuation.",
    offTopic: "I left the umbrella stand just inside the door.",
    observation:
      "Editors don't want a second pass to undo manual speaker fixes. Once those survive the rerun, review mode should show which names came from an editor.",
  },
  {
    domain: "Grocery substitutions",
    primary: "Honor no-substitution preferences for weighted produce",
    sibling: "Show blocked produce substitutions on the picker list",
    distraction:
      "Honor organic-only preferences for suggested produce substitutions",
    root: "Got the weighted produce PR back out of draft. It now honors no-substitution preferences for loose apples as well as prepacked bags; could someone check the loose-item test?",
    reply: "I see the replacement getting blocked now.",
    paraphrase:
      "On the replacement-selection diff, could we check that a picker can't swap in loose pears when the shopper asked us to leave the out-of-stock item off the order?",
    subjectChange:
      "Switching topics: the organic-only suggestion PR shouldn't recommend conventional carrots just because the pack size is closer.",
    offTopic: "Can we put the spare whiteboard back in the hallway?",
    observation:
      "Fulfillment confirmed that a shopper can opt out of replacements on loose items. Pickers need a clear reason when the swap is unavailable.",
  },
  {
    domain: "Weather map tiles",
    primary: "Retain the last available radar tile during refresh",
    sibling: "Show radar tile age while waiting for fresh imagery",
    distraction: "Retain the last selected basemap after refresh",
    root: "Good news from the hotspot test: the PR retains the last available radar tile during refresh, so I can pan across the storm without seeing blank squares.",
    reply: "Much better on the hotspot.",
    paraphrase:
      "Could the imagery cache patch cover an errored fetch as well? I'd rather keep the previous storm picture visible until its replacement actually lands.",
    subjectChange:
      "Separate issue: the basemap preference PR should remember terrain mode after a full page reload, not just after a tile refresh.",
    offTopic: "The bakery downstairs closes early today.",
    observation:
      "Forecasters would rather see the previous scan than a blank patch, as long as the overlay tells them how old the picture is.",
  },
  {
    domain: "Equipment rental",
    primary: "Release equipment holds when quote approval expires",
    sibling: "Show expired quote holds in the rental desk timeline",
    distraction: "Release equipment holds when a reservation is cancelled",
    root: "Could someone review the PR that releases equipment holds when quote approval expires? I used a draft quote with two tripods and no confirmed booking.",
    reply: "Both units are available again now.",
    paraphrase:
      "On the expiry worker diff: if the customer never signs the estimate, do those tripods go back into stock even though there's no rental to cancel?",
    subjectChange:
      "Switching topics: the reservation cancellation PR should free only the units from that booking, not another confirmed booking for the same gear.",
    offTopic: "I'll leave the window open for a few minutes after lunch.",
    observation:
      "The desk wants unsigned estimates to stop tying up gear after the deadline. The timeline should still show why the stock came back.",
  },
] as const;
