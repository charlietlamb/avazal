import type { Scenario } from "./scenarios-draft";

export const holdoutConversation = {
  "pronoun/hive-zero-spikes": ({ link, post, pull, work }) => {
    const [fix] = pull(
      "hives",
      88,
      "Ignore zero weights while the modem reconnects"
    );
    const [alerts] = pull(
      "hives",
      91,
      "Alert when a hive loses weight overnight"
    );
    const report = post(
      "apiary-ops",
      "Every time the modem reconnects the scale reports zero for a minute and the daily trend line looks like a cliff.",
      { by: "wren", benchContextOnly: true }
    );
    const ask = post(
      "apiary-ops",
      "Is it safe to roll out before the weekend inspections?",
      { root: report, by: "tamsin" }
    );
    const booth = post(
      "apiary-ops",
      "Who is covering the honey booth at the festival on Saturday?",
      { by: "wren", benchContextOnly: true }
    );
    const boothAsk = post("apiary-ops", "Can we get it moved to the morning?", {
      root: booth,
      by: "tamsin",
    });
    work([alerts], "neighbor-pr");
    work([booth, boothAsk], "non-software-thread");
    link(
      ask,
      "discusses",
      fix,
      work([fix, report, ask]),
      "prior-thread-parent"
    );
  },
  "pronoun/chairlift-wind-dropout": ({ link, post, pull, work }) => {
    const [fix] = pull(
      "chairlift",
      203,
      "Stop the lift when the wind sensor goes silent"
    );
    const [gusts] = pull(
      "chairlift",
      207,
      "Record wind gusts above the safe limit"
    );
    const root = post(
      "lift-ops",
      "The north chair wind sensor goes quiet for a few seconds now and then and the lift just carries on.",
      { by: "ines", benchContextOnly: true }
    );
    const question = post("lift-ops", "How long is the gap?", {
      root,
      by: "ferris",
      benchContextOnly: true,
    });
    const answer = post(
      "lift-ops",
      "Around ten seconds, then it comes back by itself.",
      { root, by: "ines", benchContextOnly: true }
    );
    const ask = post("lift-ops", "Has anyone started on that yet?", {
      root,
      by: "tobias",
    });
    work([gusts], "neighbor-pr");
    link(
      ask,
      "discusses",
      fix,
      work([fix, root, question, answer, ask]),
      "prior-thread-parent"
    );
  },
  "pronoun/kiln-cooling-link-midthread": ({ link, post, pull, work }) => {
    const [fix] = pull(
      "kilns",
      61,
      "Slow the cooling ramp for thick-walled pieces"
    );
    const [timer] = pull("kilns", 64, "Show elapsed time on each firing stage");
    const root = post(
      "pottery-floor",
      "Could someone look over the cooling change before the afternoon firing?",
      { by: "odalys", benchContextOnly: true }
    );
    const share = post("pottery-floor", `Here it is: ${fix.input.url}`, {
      root,
      by: "pavan",
      benchContextOnly: true,
    });
    const thanks = post("pottery-floor", "Thanks, that's the one.", {
      root,
      by: "odalys",
      benchContextOnly: true,
    });
    const ask = post(
      "pottery-floor",
      "Does this also change how fast we ramp up, or only the cooldown?",
      { root, by: "mirela" }
    );
    work([timer], "neighbor-pr");
    link(
      ask,
      "discusses",
      fix,
      work([fix, root, share, thanks, ask]),
      "prior-thread-parent"
    );
  },
  "pronoun/swell-cache-narrowed": ({ link, post, pull, work }) => {
    const [fix] = pull(
      "swell",
      55,
      "Expire cached forecasts at the top of the hour"
    );
    const [zone] = pull(
      "swell",
      58,
      "Show forecast times in the spot's local timezone"
    );
    const root = post(
      "surf-report",
      "After midnight the app still shows yesterday's swell.",
      { by: "kalani", benchContextOnly: true }
    );
    const split = post(
      "surf-report",
      "I think that's two bugs: the cache and the timezone display.",
      { root, by: "dov", benchContextOnly: true }
    );
    const narrow = post(
      "surf-report",
      "The cache one is the real problem, the timezone thing is cosmetic.",
      { root, by: "kalani", benchContextOnly: true }
    );
    const ask = post("surf-report", "Okay, can we ship that one today?", {
      root,
      by: "dov",
    });
    const lunch = post("random", "The taco truck is back on the east lot.", {
      by: "dov",
      benchContextOnly: true,
    });
    const stray = post("random", "Can we ship that one today?", { by: "nuno" });
    work([zone], "neighbor-pr");
    work([lunch, stray], "no-antecedent");
    link(
      ask,
      "discusses",
      fix,
      work([fix, root, split, narrow, ask]),
      "prior-thread-parent"
    );
  },
  "channel/furnace-annealing-flicker": ({ link, post, pull, work }) => {
    const [fix] = pull(
      "furnace",
      140,
      "Ignore door sensor flicker shorter than two seconds while annealing"
    );
    const [counter] = pull(
      "furnace",
      144,
      "Count door openings in the furnace log"
    );
    const top = post(
      "melt-room",
      "Top of my list this week: the annealing oven shuts off when the door sensor flickers, and the half-finished batch cools too fast.",
      { by: "ansel", benchContextOnly: true }
    );
    const pizza = post("melt-room", "Pizza order for Friday closes at noon.", {
      by: "luc",
      benchContextOnly: true,
    });
    const ask = post(
      "melt-room",
      "Any ETA on the item at the top of the channel? The customer keeps asking.",
      { by: "lucia" }
    );
    work([counter], "neighbor-pr");
    work([pizza], "unrelated-channel-post");
    link(ask, "discusses", fix, work([fix, top, ask]), "prior-channel-root");
  },
  "channel/scores-page-turn-offline": ({ link, post, pull, ticket, work }) => {
    const bug = ticket(
      "SCORE-31",
      "Bottom-edge taps advance the page twice",
      "On tablets a tap in the last centimetre of the screen moves two pages."
    );
    const [preload] = pull("scores", 77, "Preload the next page of the score");
    const root = post(
      "tablet-feedback",
      "Several choir members say the score jumps ahead a bar when they tap near the bottom edge.",
      { by: "greta", benchContextOnly: true }
    );
    const booking = post(
      "tablet-feedback",
      "Reminder that the rehearsal room booking closes at noon.",
      { by: "milos", benchContextOnly: true }
    );
    const ask = post(
      "tablet-feedback",
      "Is the thing from this morning fixed yet, or still open?",
      { by: "hanne" }
    );
    const offline = post("tablet-feedback", "And is offline mode finished?", {
      by: "hanne",
    });
    const [later] = pull("scores", 80, "Save scores for offline use");
    work([preload], "neighbor-pr");
    work([booking], "unrelated-channel-post");
    work([offline], "no-matching-work");
    work([later], "future-pr");
    link(ask, "discusses", bug, work([bug, root, ask]), "prior-channel-root");
  },
  "channel/decks-sync-bumped": ({ link, post, pull, work }) => {
    const [fix] = pull(
      "decks",
      312,
      "Keep review history when merging offline sessions"
    );
    const [synced] = pull("decks", 315, "Show last sync time on the deck list");
    const root = post(
      "deck-bugs",
      "Cards I reviewed offline keep coming back as new after the next sync.",
      { by: "ravi", benchContextOnly: true }
    );
    const audio = post(
      "deck-bugs",
      "Does anyone know where the Mandarin audio files live?",
      { by: "joon", benchContextOnly: true }
    );
    const bump = post("deck-bugs", "Bumping this one, support keeps asking.", {
      by: "petra",
    });
    work([synced], "neighbor-pr");
    work([audio], "unrelated-channel-post");
    link(bump, "discusses", fix, work([fix, root, bump]), "prior-channel-root");
  },
  "author/mash-gravity-target": ({ link, post, pull, work }) => {
    const [fix] = pull(
      "mash",
      61,
      "Apply updated gravity targets to batches already in progress"
    );
    const [alarms] = pull(
      "mash",
      62,
      "Reload fermenter alarm thresholds without a restart"
    );
    const first = post(
      "quality",
      "Batches keep getting logged against last week's gravity target even after we change it.",
      { by: "ottilie", benchContextOnly: true }
    );
    const second = post(
      "planning",
      "The new target has to reach batches that already started, not just new ones.",
      { by: "ottilie", benchContextOnly: true }
    );
    const rival = post(
      "quality",
      "Same story with the fermenter alarms, they hold on to the old thresholds.",
      { by: "benedikt", benchContextOnly: true }
    );
    const claim = post(
      "ops-chat",
      "Starting on mine after lunch, shout if someone already has it.",
      { by: "ottilie" }
    );
    work([alarms, rival], "neighbor-pr");
    link(
      claim,
      "discusses",
      fix,
      work([fix, first, second, claim]),
      "prior-author-posts"
    );
  },
  "author/seams-not-the-sleeve": ({ link, post, pull, work }) => {
    const [fix, ...merge] = pull(
      "seams",
      29,
      "Round half sizes up in the size chart",
      undefined,
      "merged"
    );
    const [sleeves] = pull(
      "seams",
      57,
      "Correct sleeve length for petite sizes"
    );
    const first = post(
      "pattern-review",
      "The size chart rounds half sizes down, so a 38.5 ends up as a 38.",
      { by: "dmitri", benchContextOnly: true }
    );
    const second = post(
      "support",
      "People on half sizes keep ordering the wrong fit.",
      { by: "dmitri", benchContextOnly: true }
    );
    const rival = post(
      "pattern-review",
      "The sleeve length is also off by a centimetre on the petite range.",
      { by: "yusra", benchContextOnly: true }
    );
    const ask = post(
      "release-notes",
      "Friday's release should have the other one I mentioned, not PR 57.",
      { by: "dmitri" }
    );
    work([sleeves, rival], "named-sibling-pr");
    link(
      ask,
      "discusses",
      fix,
      work([fix, ...merge, first, second, ask]),
      "prior-author-posts"
    );
  },
  "author/lessons-latest-topic": ({ link, post, pull, ticket, work }) => {
    const [video] = pull(
      "lessons",
      118,
      "Keep video quality after the half-hour mark"
    );
    const old = post(
      "tutor-success",
      "Video drops to audio only about half an hour into longer lessons.",
      { by: "cormac", benchContextOnly: true }
    );
    const charge = ticket(
      "TUTR-18",
      "Parents are charged twice when a paid lesson is rescheduled"
    );
    const [receipt] = pull("lessons", 121, "Show refund status on the receipt");
    const recent = post(
      "billing-help",
      "A parent paid for Thursday's lesson, moved it to Friday, and got billed again.",
      { by: "cormac", benchContextOnly: true }
    );
    const rival = post(
      "billing-help",
      "Refunds for cancelled lessons take two weeks to show up.",
      { by: "ilse", benchContextOnly: true }
    );
    const footer = post(
      "general",
      "The invoice footer still has our old company address.",
      { by: "zadie", benchContextOnly: true }
    );
    const ask = post(
      "general",
      "Could someone look at the thing I just raised?",
      { by: "cormac" }
    );
    const stray = post("general", "Could someone take mine?", { by: "zadie" });
    work([video, old], "older-topic");
    work([receipt, rival], "neighbor-pr");
    work([footer, stray], "no-matching-work");
    link(
      ask,
      "discusses",
      charge,
      work([charge, recent, ask]),
      "prior-author-posts"
    );
  },
  "handoff/wells-pressure-ticket-only": ({
    link,
    post,
    pull,
    ticket,
    work,
  }) => {
    const unit = ticket(
      "WELL-40",
      "Imported pumps report pressure in the wrong unit",
      "Pumps migrated from the old fleet send kilopascals where we expect psi."
    );
    const [display] = pull(
      "wells",
      93,
      "Show pressure in bar and psi on the pump page"
    );
    const start = post(
      "well-ops",
      "I've started digging into the pressure readings on the imported pumps, nothing to review yet.",
      { by: "kai", benchContextOnly: true }
    );
    const leave = post("well-ops", "I'm out from tomorrow for two weeks.", {
      by: "kai",
      benchContextOnly: true,
    });
    const cover = post(
      "well-ops",
      "I'll pick up what Kai was working on while Kai is away.",
      { by: "salma" }
    );
    work([display], "neighbor-pr");
    link(
      cover,
      "discusses",
      unit,
      work([unit, start, leave, cover]),
      "prior-author-posts"
    );
  },
  "handoff/bins-two-routes-in-flight": ({ link, post, pull, work }) => {
    const [holiday] = pull(
      "bins",
      72,
      "Skip collection routes during public holiday weeks"
    );
    const [blocked] = pull(
      "bins",
      75,
      "Skip stops marked as blocked on the route sheet"
    );
    const flight = post(
      "route-planning",
      "I've got two route changes in flight: one for holiday weeks and one for blocked stops.",
      { by: "anselm", benchContextOnly: true }
    );
    const move = post(
      "route-planning",
      "I'm moving to the depot team on Monday.",
      { by: "anselm", benchContextOnly: true }
    );
    const vague = post(
      "route-planning",
      "I'll pick up the route change Anselm had in flight.",
      { by: "ximena" }
    );
    const narrowed = post(
      "route-planning",
      "Just the holiday one for now, the blocked-stop one can wait.",
      { by: "ximena" }
    );
    work([blocked], "sibling-pr");
    work([vague], "ambiguous-handoff");
    link(
      narrowed,
      "discusses",
      holiday,
      work([holiday, flight, move, narrowed]),
      "prior-channel-root"
    );
  },
  "handoff/cycles-covering-while-out": ({ link, post, pull, work }) => {
    const [fix] = pull(
      "cycles",
      204,
      "Mark a bike as docked only after the lock confirms"
    );
    const [capacity] = pull(
      "cycles",
      208,
      "Show dock capacity on the station list"
    );
    const ready = post(
      "dock-ops",
      "My fix for stations reporting full while a bike is still being returned is ready for review.",
      { by: "maelle", benchContextOnly: true }
    );
    const cover = post(
      "dock-ops",
      "Isaura, can you cover Maelle's docking fix while Maelle is out next week?",
      { by: "bastien" }
    );
    const accept = post("dock-ops", "Yes, I'll start tomorrow.", {
      by: "isaura",
      benchContextOnly: true,
    });
    work([capacity], "neighbor-pr");
    link(
      cover,
      "discusses",
      fix,
      work([fix, ready, cover, accept]),
      "prior-author-posts"
    );
  },
  "standup/kennels-described-work": ({ post, pull, ticket, touch, work }) => {
    const [reminder] = pull(
      "kennels",
      33,
      "Send vaccination expiry reminders a week earlier"
    );
    const clash = ticket("KEN-12", "Dog walks double-booked for the same slot");
    const grooming = ticket(
      "KEN-15",
      "Round grooming prices to the nearest dollar"
    );
    const [photos] = pull(
      "kennels",
      36,
      "Email owners a daily photo of their dog"
    );
    const update = post(
      "team-checkin",
      "Update: the vaccination reminder change goes out in tomorrow's deploy, the double-booked walks are still being reproduced, and I'm leaving the grooming price rounding until next sprint.",
      { by: "ruairi" }
    );
    const quiet = post(
      "team-checkin",
      "Nothing new from me, still in meetings about the holiday rota.",
      { by: "bea" }
    );
    work([photos], "neighbor-pr");
    work([grooming], "postponed-in-standup");
    work([quiet], "no-matching-work");
    touch(update, "standup", [
      [reminder, work([reminder]), "paraphrase"],
      [clash, work([clash]), "paraphrase"],
    ]);
  },
  "standup/returns-negated-form": ({ post, pull, ticket, touch, work }) => {
    const [rounding, ...merge] = pull(
      "returns",
      90,
      "Round withholding to the cent before summing",
      undefined,
      "merged"
    );
    const sandbox = ticket("RTN-31", "E-file sandbox rejects test submissions");
    const [amended] = pull("returns", 94, "Add the amended return form");
    const update = post(
      "daily",
      "Finished the withholding rounding yesterday, still waiting on the vendor about the sandbox rejections, and no, I'm not touching the amended form this week.",
      { by: "farid" }
    );
    const deck = post("daily", "Polishing the quarterly slide deck today.", {
      by: "pilar",
    });
    work([amended], "negated-in-standup");
    work([deck], "no-matching-work");
    touch(update, "standup", [
      [rounding, work([rounding, ...merge]), "paraphrase"],
      [sandbox, work([sandbox]), "paraphrase"],
    ]);
  },
  "standup/boulders-thread-reply": ({ post, pull, ticket, touch, work }) => {
    const [colours, ...merge] = pull(
      "boulders",
      18,
      "Use a colour-blind safe palette for route grades",
      undefined,
      "merged"
    );
    const waitlist = ticket("BLDR-9", "Waitlist emails are sent twice");
    const exportMap = ticket("BLDR-11", "Export the gym map as a PDF");
    const [setters] = pull(
      "boulders",
      21,
      "Show route setter names on the grade list"
    );
    const root = post("standup-thread", "Standup thread, drop yours below.", {
      by: "gwen",
      benchContextOnly: true,
    });
    const reply = post(
      "standup-thread",
      "Shipped the new grade colours yesterday. Duplicate waitlist emails are next, but the map export isn't happening this sprint.",
      { root, by: "mattias" }
    );
    work([setters], "neighbor-pr");
    work([exportMap], "not-this-sprint");
    work([root], "standup-prompt");
    touch(reply, "standup", [
      [colours, work([colours, ...merge]), "paraphrase"],
      [waitlist, work([waitlist]), "paraphrase"],
    ]);
  },
  "duplicate/gigs-refunded-seats": ({ link, post, pull, ticket, work }) => {
    const original = ticket(
      "GIG-23",
      "Refunded seats are never released back to the seat map"
    );
    const slow = ticket("GIG-27", "Seat map is slow to load on phones");
    const [cache] = pull("gigs", 51, "Cache the seat map between page loads");
    const report = post(
      "box-office",
      "A couple asked why the front-row pair they wanted never opened up again after the previous buyer got their money back.",
      { by: "emeka" }
    );
    work([slow], "different-bug");
    work([cache], "neighbor-pr");
    link(report, "discusses", original, work([original, report]), "paraphrase");
  },
  "duplicate/rx-explicit-key": ({ link, post, pull, ticket, work }) => {
    const original = ticket(
      "RXQ-8",
      "Order marked ready while still being packed"
    );
    const late = ticket("RXQ-9", "Delivery notices arrive hours late");
    const [pickup] = pull(
      "refills",
      44,
      "Send a second text when an order is picked up"
    );
    const report = post(
      "pharmacy-help",
      "Another one for RXQ-8, a patron got the pickup text and the bag wasn't ready.",
      { by: "nadia" }
    );
    work([late], "different-bug");
    work([pickup], "neighbor-pr");
    link(report, "discusses", original, work([original, report]), "key");
  },
  "duplicate/plots-other-platform": ({ link, post, pull, ticket, work }) => {
    const android = ticket(
      "PLOT-14",
      "Water-ban banner is missing in the Android app"
    );
    const tablet = ticket("PLOT-19", "Water-ban banner is missing on iPad");
    const [endDate] = pull(
      "plots",
      38,
      "Show the water-ban end date on the plot page"
    );
    const report = post(
      "member-help",
      "A member on the tablet from Apple says the watering restriction notice never appears for them.",
      { by: "ingrid" }
    );
    const web = post(
      "member-help",
      "Someone using the mobile website says the notice is missing there too.",
      { by: "ingrid" }
    );
    work([android], "other-platform");
    work([endDate], "neighbor-pr");
    work([web], "no-matching-work");
    link(report, "discusses", tablet, work([tablet, report]), "paraphrase");
  },
} satisfies Record<string, Scenario>;
