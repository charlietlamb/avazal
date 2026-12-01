import { TRIGGER_SENSITIVITY } from "@avazal/schema/ambient/policy";
import { titleShare } from "@avazal/schema/refs/title-match";
import { matchedItem, type OpenItem } from "../src/domain/triggers/item-match";

const lvl = (p: number) =>
  (["strict", "standard", "relaxed"] as const)
    .filter((l) => p >= TRIGGER_SENSITIVITY[l].about)
    .join(",") || "none";

const cases: [string, string][] = [
  ["Fix export button", "Fixed the export button just now"],
  ["Fix export button", "export is fixed"],
  ["Fix export button", "The export btn works again"],
  ["Fix export button", "The export button is NOT fixed yet"],
  ["Fix export button", "export button still broken, not fixing today"],
  [
    "Ship onboarding checklist",
    "Shipping the onboarding checklist is in progress as of this morning",
  ],
  ["Ship onboarding checklist", "onboarding list went out"],
  ["Ship onboarding checklist", "We launched the new user checklist"],
  ["Fix the login redirect", "The login page redirects fine now"],
  ["Fix the login redirect", "login redirect fixed"],
  ["Fix the login redirect", "redirect after login is fixed"],
  ["Fix the login redirect", "Fix the login redirect on mobile is done"],
  ["Onboarding", "Onboarding is done"],
  ["Billing v2", "billing v2 is live"],
  ["Write Q3 board deck", "board deck for Q3 is written"],
  ["Migrate DB to Postgres 16", "postgres 16 migration done"],
  ["Rédiger la FAQ", "la FAQ est rédigée"],
  ["Rédiger la FAQ", "la faq est redigee"],
  ["修复登录跳转", "登录跳转已修复"],
  ["Fix login bug", "🎉"],
  ["Fix the export to CSV", "the CSV export is done"],
  [
    "Update pricing page",
    "a quick note about the pricing page update, it's done",
  ],
  ["Hire a designer", "We should hire someone for design"],
  ["Call Acme about renewal", "Acme renewal call happened, they're in"],
  ["Fix a bug", "found a bug"],
  ["Fix a bug", "this is a long message about fixing things a lot"],
  ["Ship v2", "shipped v2"],
  ["Reopen: Fix export button", "export button broke again, reopening"],
];
for (const [title, text] of cases) {
  const p = titleShare(title, text);
  console.log(`${p.toFixed(2)}\t${lvl(p)}\t${title}\t|\t${text}`);
}

const item = (itemId: string, title: string): OpenItem => ({
  conversationId: "chcv_general" as never,
  listId: "F0TODO" as never,
  itemId,
  title,
});
const ref = {
  source: "chat",
  conversationId: "chcv_general",
  id: "1.0",
} as never;
const pick = (titles: string[], text: string) => {
  const m = matchedItem(
    titles.map((t, i) => item(`R${i}`, t)),
    { message: ref, text, urls: [] }
  );
  console.log(
    `PICK ${m ? `${m.title} p=${m.p.toFixed(2)} (${lvl(m.p)})` : "none"}\t<= ${JSON.stringify(text.slice(0, 90))} among ${JSON.stringify(titles)}`
  );
};
pick(
  ["Fix the login redirect", "Fix the login redirect on mobile"],
  "fixed the login redirect"
);
pick(
  ["Fix the login redirect", "Fix the login redirect on mobile"],
  "fixed the login redirect on desktop, mobile still open"
);
pick(
  ["Fix the login redirect", "Fix the login redirect on mobile"],
  "login redirect on mobile is fixed"
);
pick(
  ["Fix export button", "Ship billing page"],
  "Fixed the export button and shipped the billing page"
);
pick(["Fix export button", "Fix export to CSV"], "fixed export");
pick(["Fix export button", "Fix export to CSV"], "fixed the CSV export button");
pick(["Write docs", "Write onboarding docs"], "wrote the docs");
pick(["Update the pricing page", "Update the team page"], "Updated the page");
const long =
  "Weekly update: " +
  "we worked on the login flow, the export pipeline, pricing copy, the onboarding emails, the billing retries and a bunch of other things the team cared about, fixing and shipping what we could. ".repeat(
    20
  );
pick(
  [
    "Fix the login redirect",
    "Ship onboarding checklist",
    "Update the pricing page",
    "Fix export button",
    "Retry billing webhooks",
  ],
  long
);
