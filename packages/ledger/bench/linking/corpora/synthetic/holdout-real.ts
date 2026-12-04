import type { Scenario } from "./scenarios-draft";

export const holdoutReal = {
  "real/6138d94a305e": ({ link, post, pull, work }) => {
    const cache = pull(
      "server",
      6869,
      "Cut Neon read time and egress with a session cookie cache and read indexes",
      "Cuts read time and egress of the heaviest queries: a 60 s session cookie cache, read indexes and narrow columns. Behaviour is unchanged.",
      "merged"
    );
    const batch = pull(
      "server",
      4594,
      "Set-based batch pages and thread pages; stable threads order",
      undefined,
      "merged"
    );
    const report = post(
      "platform",
      "Chat realtime streams close right after connecting and clients reconnect every 3 s. A session healed with an active organization still looks org-less in the cookie cache for up to a minute, and every request heals it again."
    );
    link(
      report,
      "discusses",
      cache[0],
      work([...cache, report]),
      "real-github"
    );
    work(batch, "same-area");
  },
  "real/ee5e1daf62ed": ({ link, pull, work }) => {
    const move = pull(
      "web",
      3270,
      "Move the Workspace under /w with permanent redirects",
      "Every Workspace route moves under /w with permanent redirects from the old paths. One path table defines the root and the paths.",
      "merged"
    );
    const issuer = pull(
      "web",
      4705,
      "Serve the ledger issuer routes on www",
      undefined,
      "merged"
    );
    const [fix] = pull(
      "web",
      8022,
      "Copied item links use the /w Workspace chat path",
      `Follow-up to ${move[0].input.url}. The copy-link row action still builds the pre-/w chat path, which only works through the redirect. It now builds from the shared path table.`
    );
    link(fix, "refs", move[0], work([...move, fix]), "real-github");
    work(issuer, "same-area");
  },
  "real/7f4be6369be3": ({ link, pull, work }) => {
    const repair = pull(
      "server",
      4896,
      "Keep the Gmail unread badge in step with Gmail",
      "Every five-minute sweep compares Gmail's unread Inbox count with Avazal's. When they differ, the label reconcile runs immediately and imports older unread Inbox mail.",
      "merged"
    );
    const hourly = pull(
      "server",
      8343,
      "Reconcile Gmail read and inbox labels hourly",
      undefined,
      "merged"
    );
    const [revert] = pull(
      "server",
      6587,
      "Revert the Gmail unread drift repair",
      `Reverts ${repair[0].input.url}. Gmail's unread count includes Promotions, Social and Updates, so the reconcile fired every minute and hit rate limits on the message list. Back to the hourly reconcile.`
    );
    link(revert, "refs", repair[0], work([...repair, revert]), "real-github");
    work(hourly, "same-area");
  },
  "real/a79b868c67fe": ({ link, pull, work }) => {
    const durability = pull(
      "server",
      7502,
      "Queue durability and tracking integrity",
      "One shared enqueue retry with jittered exponential backoff, used everywhere. Closes the queue durability and tracking integrity audit findings.",
      "merged"
    );
    const hardening = pull(
      "server",
      5803,
      "API input hardening",
      undefined,
      "merged"
    );
    const [retry] = pull(
      "server",
      7907,
      "Retry the trigger-match enqueue",
      `Stacked on ${durability[0].input.url}. A failed trigger fire enqueue died at once and the fire was lost. It now runs the shared retry schedule and logs an error when retries are spent.`
    );
    link(
      retry,
      "refs",
      durability[0],
      work([...durability, retry]),
      "real-github"
    );
    work(hardening, "same-area");
  },
  "real/6bf0fb02d705": ({ link, post, pull, work }) => {
    const gating = pull(
      "server",
      8446,
      "Notices: only imported, joined conversations; one delivery per user",
      "The notices stream delivers each notice to at most one of a user's open streams. Backlog never produces banners.",
      "merged"
    );
    const tabs = pull(
      "web",
      6781,
      "Notices: one delivering tab, message deep links, retractions, permission prompt",
      "Only one tab per browser profile runs the notice stream. Toasts and retractions reach the other tabs over a broadcast channel.",
      "merged"
    );
    const unread = pull(
      "server",
      2051,
      "Slack: clear unread when you read in another Slack client",
      undefined,
      "merged"
    );
    const report = post(
      "notifications",
      "When someone deletes a message I was pinged about, the banner stays on screen. The client already knows how to close it; the server never tells it to."
    );
    const item = work([...gating, ...tabs, report]);
    link(report, "discusses", gating[0], item, "real-github");
    link(report, "discusses", tabs[0], item, "real-github");
    work(unread, "same-area");
  },
  "real/34580fd9cec2": ({ link, post, pull, work }) => {
    const deletion = pull(
      "server",
      1632,
      "Notices: retract a delivered notice when its message is deleted",
      "The stream sends a retraction frame once for a delivered notice when its message is deleted, then forgets the id.",
      "merged"
    );
    const tabs = pull(
      "web",
      6781,
      "Notices: one delivering tab, message deep links, retractions, permission prompt",
      undefined,
      "merged"
    );
    const report = post(
      "notifications",
      "A message was edited to drop my mention and the notification banner is still showing. Slack takes it down in that case."
    );
    link(
      report,
      "discusses",
      deletion[0],
      work([...deletion, report]),
      "real-github"
    );
    work(tabs, "same-area");
  },
  "real/4773f7e37f95": ({ link, post, pull, work }) => {
    const files = pull(
      "web",
      4956,
      "Stop the Files loader fanning out every document read",
      "Production returned busy 503s from the admission limiter during bursts of document reads. The Files loader warmed every document at once whenever it ran.",
      "merged"
    );
    const directory = pull(
      "web",
      5049,
      "Load the Todo agent directory once and serve it instantly",
      undefined,
      "merged"
    );
    const report = post(
      "web-perf",
      "Hovering sidebar rows and rail tiles still re-runs the whole chat warm-up on every hover. It is the same hover preload burst we just removed from the Files route."
    );
    link(
      report,
      "discusses",
      files[0],
      work([...files, report]),
      "real-github"
    );
    work(directory, "same-area");
  },
  "real/78ee371ae521": ({ link, post, pull, work }) => {
    const pane = pull(
      "web",
      7424,
      "Paint a Todo item's pane from its row on the first frame",
      "Opening a Todo item paints its pane from the cached row on the first frame. The pane edge becomes a non-inheriting property set on the card surface.",
      "merged"
    );
    const thread = pull(
      "web",
      8607,
      "Perf: instant 250-reply thread open, rail route preload, unstallable thread bench",
      undefined,
      "merged"
    );
    const report = post(
      "frontend-qa",
      "The split focused-outline test fails. The focus edge colour now resolves on the card surface rather than the pane card, but the test still reads it from the old element."
    );
    link(report, "discusses", pane[0], work([...pane, report]), "real-github");
    work(thread, "same-area");
  },
  "real/f5c3c11d3ab3": ({ link, post, pull, work }) => {
    const store = pull(
      "ledger",
      9350,
      "LinkStore with link log, pair blocking, edge ranges and identity log",
      "LinkStore over the link log and edge ranges. Assert appends under the org watermark lock and re-projects touched pairs; rejected pairs block links.",
      "merged"
    );
    const events = pull(
      "ledger",
      5263,
      "EventStore with append, timeline, work and boxed search",
      undefined,
      "merged"
    );
    const report = post(
      "ledger-audit",
      "The audit flagged two lows in the link store. The rejected-pair check matches both directions with one OR and may not use the index, and projection runs more than once per assert."
    );
    link(
      report,
      "discusses",
      store[0],
      work([...store, report]),
      "real-github"
    );
    work(events, "same-area");
  },
  "real/15337327d999": ({ link, post, pull, work }) => {
    const sensitivity = pull(
      "server",
      8946,
      "Triggers: per-trigger sensitivity (strict / standard / relaxed)",
      "Adds a per-trigger sensitivity level to message triggers. Backend only. One policy table holds the bar for each level.",
      "merged"
    );
    const confidence = pull(
      "server",
      7379,
      "Triggers: run match confidence, near-miss skips, an hourly cap and relaxed-level drafts",
      undefined,
      "merged"
    );
    const report = post(
      "triggers",
      "The strict, standard and relaxed bars are still placeholders. We need them measured against real model probabilities and a much larger labelled set."
    );
    link(
      report,
      "discusses",
      sensitivity[0],
      work([...sensitivity, report]),
      "real-github"
    );
    work(confidence, "same-area");
  },
} satisfies Record<string, Scenario>;
