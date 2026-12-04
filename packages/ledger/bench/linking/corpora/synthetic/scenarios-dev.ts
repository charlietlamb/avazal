import type { Scenario } from "./scenarios-draft";

export const devReferences = {
  "fixes-no-linear": ({ link, pull, work }) => {
    const [report] = pull(
      "courier",
      127,
      "Add route sorting after dispatch cutoff"
    );
    const [patch] = pull(
      "courier",
      130,
      "Extend deferred sorting to overnight deliveries",
      `Refs ${report.input.url}`
    );
    const missing = pull(
      "courier",
      131,
      "Print dispatch region on invoices",
      "Fixes ENG-12"
    );
    link(patch, "refs", report, work([report, patch]), "url");
    work(missing, "unresolved-linear-key");
  },
  "bare-number": ({ link, post, pull, work }) => {
    const correct = pull("payroll", 12, "Export wages in cents");
    const otherRepo = pull("payslips", 12, "Increase footer contrast");
    const request = post(
      "payday",
      "Can we land #12? The bank needs whole cents."
    );
    const noise = post("general", "Anyone have a spare locker? Mine is #12.");
    link(
      request,
      "discusses",
      correct[0],
      work([...correct, request]),
      "bare-number"
    );
    work(otherRepo, "same-number");
    work([noise], "not-a-pr-number");
  },
  "unmentioned-pr": ({ link, post, pull, work }) => {
    const prompt = post(
      "field",
      "A surveyor's map starts blank in airplane mode even after the tiles finished downloading.",
      { benchContextOnly: true }
    );
    const reply = post(
      "field",
      "It should paint from disk before trying the network.",
      { root: prompt }
    );
    const patch = pull(
      "field-map",
      48,
      "Hydrate viewport from persisted offline tiles"
    );
    link(
      reply,
      "discusses",
      patch[0],
      work([prompt, reply, ...patch]),
      "paraphrase"
    );
  },
  "sibling-pr-trap": ({ link, post, pull, ticket, work }) => {
    const bug = ticket("CART-79", "Stop reapplying vouchers on page reload");
    const code = pull("shop", 81, "Make voucher redemption idempotent");
    const metrics = pull("shop", 82, "Count replayed voucher redemptions");
    const request = post(
      "shop",
      "Please make a refresh harmless; counting the repeated voucher charges won't prevent them."
    );
    const item = work([bug, ...code, ...metrics, request]);
    link(request, "discusses", code[0], item, "paraphrase");
    link(code[0], "implements", bug, item, "paraphrase");
    link(metrics[0], "implements", bug, item, "paraphrase");
  },
  revert: ({ link, pull, work }) => {
    const change = pull(
      "reader",
      207,
      "Enable parallel PDF previews",
      undefined,
      "merged"
    );
    const cosmetic = pull(
      "reader",
      209,
      "Rename parallel PDF preview button",
      undefined,
      "merged"
    );
    const undo = pull(
      "reader",
      212,
      "Disable the new preview fan-out",
      "Back out parallel PDF previews; rendering multiple pages together exhausted memory.",
      "merged"
    );
    link(undo[0], "refs", change[0], work([...change, ...undo]), "paraphrase");
    work(cosmetic, "adjacent-change");
  },
  "multi-pr-deploy": ({ post, pull, touch, work }) => {
    const retry = pull(
      "billing",
      302,
      "Retry suspended tax lookups",
      undefined,
      "merged"
    );
    const format = pull(
      "billing",
      305,
      "Round cash totals for Swedish receipts",
      undefined,
      "merged"
    );
    const prior = pull(
      "billing",
      306,
      "Round cash totals for Danish receipts",
      undefined,
      "merged"
    );
    const release = post(
      "billing-releases",
      `Billing is live. Shipped:\n- ${retry[0].input.url}\n- ${format[0].input.url}`
    );
    const future = pull(
      "billing",
      308,
      "Retry suspended tax lookups from statements",
      undefined,
      "merged"
    );
    touch(release, "deploy", [
      [retry[0], work(retry), "url"],
      [format[0], work(format), "url"],
    ]);
    work(prior, "omitted-from-manifest");
    work(future, "future-merge");
  },
} satisfies Record<string, Scenario>;
