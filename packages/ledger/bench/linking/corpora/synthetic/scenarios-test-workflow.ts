import type { Scenario } from "./scenarios-draft";

export const testWorkflow = {
  incident: ({ link, post, pull, ticket, work }) => {
    const page = post(
      "on-call",
      "Production digest jobs are piling up; the workers report that their leases never expire.",
      { benchContextOnly: true }
    );
    const incident = ticket(
      "MAIL-404",
      "Incident: digest queue stalled after leader change"
    );
    const reply = post(
      "on-call",
      "Triage confirmed stale leases on the old leader. The incident is the stuck digest queue, not the delay in the mail gateway.",
      { root: page }
    );
    const mitigation = pull(
      "digest",
      406,
      "Release stale worker leases on leader change"
    );
    const preventive = ticket("MAIL-412", "Chart digest queue depth daily");
    const item = work([page, incident, reply, ...mitigation]);
    link(reply, "discusses", incident, item, "paraphrase");
    link(mitigation[0], "implements", incident, item, "paraphrase");
    work([preventive], "post-incident-follow-up");
  },
  "follow-up-duplicate": ({ link, post, pull, ticket, work }) => {
    const original = ticket(
      "PORT-52",
      "Do not show canceled sailings in the timetable"
    );
    const repeated = post(
      "dock-office",
      "Customers see a boat that isn't running in the timetable. Support already logged this as PORT-52; no new task."
    );
    const followUp = ticket(
      "PORT-67",
      "Write a notice for canceled sailings",
      "The timetable fix in PORT-52 is done. Travelers still need a notice on the departures board."
    );
    const patch = pull(
      "terminal-board",
      233,
      "Display canceled sailing notices",
      "Refs PORT-67."
    );
    const prior = work([original, repeated]);
    link(repeated, "discusses", original, prior, "key");
    link(followUp, "refs", original, prior, "key");
    link(patch[0], "refs", followUp, work([followUp, ...patch]), "key");
  },
  handoff: ({ link, post, pull, ticket, work }) => {
    const report = ticket(
      "METRICS-344",
      "Remove cached headcounts after employee transfers"
    );
    const request = post(
      "staffing",
      "The headcount still includes the person who transferred yesterday. The worker must evict counts for both offices."
    );
    const patch = pull(
      "metrics",
      353,
      "Evict headcount totals for source and destination offices"
    );
    const relay = post(
      "evening",
      "Taking over the headcount bug after shift change. Both offices show the same employee after a transfer."
    );
    const separate = post(
      "evening",
      "Shift handoff: send the office headcounts to catering."
    );
    const item = work([report, request, ...patch, relay]);
    link(request, "discusses", patch[0], item, "paraphrase");
    link(relay, "discusses", report, item, "paraphrase");
    work([separate], "unrelated-handoff");
  },
  standup: ({ link, post, pull, ticket, touch, work }) => {
    const migration = ticket(
      "MUSE-93",
      "Migrate exhibit captions to the new kiosk"
    );
    const tablet = ticket("VIS-24", "Replace the reception tablet mount");
    const translations = ticket("MUSE-96", "Proofread the Italian tour");
    const patch = pull("kiosk", 91, "Load captions from the new exhibit feed");
    const standup = post(
      "museum-sync",
      "Check-in: MUSE-93 is waiting on the kiosk deploy; VIS-24 has vendor approval; MUSE-96 is blocked on the final recording."
    );
    const kiosk = work([migration, ...patch]);
    link(patch[0], "implements", migration, kiosk, "paraphrase");
    touch(standup, "standup", [
      [migration, kiosk, "key"],
      [tablet, work([tablet]), "key"],
      [translations, work([translations]), "key"],
    ]);
  },
  "shared-word-decoys": ({ link, post, pull, ticket, work }) => {
    const right = ticket(
      "ORCH-86",
      "Prevent duplicate apple counts during harvest import"
    );
    const app = pull("inventory", 812, "Deduplicate harvest counts by crate");
    const wrong = ticket(
      "ORCH-87",
      "Publish counts from the apple harvest survey"
    );
    const report = post(
      "orchard",
      "When the crate tally gets loaded twice, it doubles the apple inventory."
    );
    const local = post(
      "orchard",
      "Can we count the apple harvest survey participants before ordering lunch?"
    );
    const item = work([right, ...app, report]);
    link(report, "discusses", right, item, "paraphrase");
    link(app[0], "implements", right, item, "paraphrase");
    work([wrong], "shared-vocabulary");
    work([local], "unrelated-shared-word-thread");
  },
} satisfies Record<string, Scenario>;
