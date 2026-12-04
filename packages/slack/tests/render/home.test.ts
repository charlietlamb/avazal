import { describe, expect, test } from "bun:test";
import { HomeModel, SetupStepId } from "@avazal/schema/assistant/home-model";
import { BotMessage } from "@avazal/schema/slack/messages";
import { HomeView } from "@avazal/schema/slack/views";
import { renderHome, renderSignedOut } from "@avazal/slack/render/home";
import { renderWelcome, slackHomeUrl } from "@avazal/slack/render/welcome";
import { assertProperty } from "@avazal/testing/property/runs";
import { hostileText } from "@avazal/testing/property/strings";
import { FastCheck, Schema } from "effect";

const LINKS = { web: "https://avazal.com" };
const NOW = 1_764_322_860;

const iso = (seconds: number) => new Date(seconds * 1000).toISOString();

const fixture = async (name: string): Promise<unknown> =>
  Bun.file(
    new URL(`../../fixtures/blocks/${name}.json`, import.meta.url)
  ).json();

const strict = { onExcessProperty: "error" } as const;
const decodeHome = Schema.decodeUnknownSync(HomeView, strict);
const decodeMessage = Schema.decodeUnknownSync(BotMessage, strict);
const isHome = Schema.is(HomeView, strict);
const decodeModel = Schema.decodeUnknownSync(HomeModel);

const permalink = (channel: string, ts: string) =>
  `https://avazal.slack.com/archives/${channel}/p${ts.replace(".", "")}`;

const ask = (
  conversationId: string,
  channel: string,
  ts: string,
  preview: string,
  author: { name: string; workspace?: string },
  where: { name: string; kind: string }
) => ({
  ref: { source: "chat", conversationId, id: ts },
  conversationName: where.name,
  conversationKind: where.kind,
  permalink: permalink(channel, ts),
  author: {
    name: author.name,
    external: author.workspace !== undefined,
    ...(author.workspace === undefined ? {} : { workspace: author.workspace }),
  },
  preview,
});

const SUPPORT = { name: "support", kind: "channel" };
const LEO = { name: "Leo Park", workspace: "Mintlify" };
const LENA = { name: "Lena Fischer", workspace: "Mintlify" };

const owed = (
  base: ReturnType<typeof ask>,
  askedAt: number,
  group: "yours" | "customers"
) => ({
  ...base,
  askedAt: iso(askedAt),
  group,
  reason: group === "yours" ? "direct" : "customer",
  urgent: false,
  stage: "open",
});

const SETTINGS = {
  reactionTriggers: {
    claim: "eyes",
    run: "robot_face",
    watch: "bell",
    done: "white_check_mark",
  },
  urgentDm: false,
  agentDm: true,
  defaultAgent: null,
  agents: ["Claude", "Codex", "Capy"].map((name) => ({
    name,
    pick: { connectionId: `acred_${name.toLowerCase()}`, targetId: null },
  })),
};

const steps = (done: number) =>
  SetupStepId.literals.map((id, index) => ({ id, done: index < done }));

const tracking = (base: ReturnType<typeof ask>, rest: object) => ({
  ref: base.ref,
  working: false,
  ...rest,
});

const usage = ask(
  "chcv_support",
  "C0CBZASTGE8",
  "1764233460.000600",
  "Usage resets twice on annual plans",
  LEO,
  SUPPORT
);
const csv = ask(
  "chcv_support",
  "C0CBZASTGE8",
  "1764147060.000700",
  "CSV export drops rows over 10k",
  LENA,
  SUPPORT
);
const invoice = ask(
  "chcv_support",
  "C0CBZASTGE8",
  "1764060660.000800",
  "Invoice PDFs show the old VAT number",
  LEO,
  SUPPORT
);

const MODEL = decodeModel({
  workspaceName: "Autumn",
  updatedAt: iso(NOW),
  counts: { yours: 3, customers: 2, urgent: 0 },
  yours: [
    owed(
      ask(
        "chcv_support",
        "C0CBZASTGE8",
        "1764319260.000100",
        "Does the usage API take idempotency keys?",
        LEO,
        SUPPORT
      ),
      NOW - 3600,
      "yours"
    ),
    owed(
      ask(
        "chcv_eng",
        "C0CBENG0001",
        "1764312060.000200",
        "Can you review the entitlements migration?",
        { name: "Daniel Ortiz" },
        { name: "eng", kind: "channel" }
      ),
      NOW - 3 * 3600,
      "yours"
    ),
    owed(
      ask(
        "chcv_dm_priya",
        "D0CBPRIYA01",
        "1764248400.000300",
        "OK to raise Mintlify's cap to 2M events?",
        { name: "Priya Raman" },
        { name: "Priya Raman", kind: "dm" }
      ),
      1_764_248_400,
      "yours"
    ),
  ],
  customers: [
    owed(
      ask(
        "chcv_support",
        "C0CBZASTGE8",
        "1764321360.000400",
        "Can exports include archived seats?",
        LENA,
        SUPPORT
      ),
      NOW - 25 * 60,
      "customers"
    ),
    owed(
      ask(
        "chcv_support",
        "C0CBZASTGE8",
        "1764149460.000500",
        "Any ETA on proration for seat changes?",
        LEO,
        SUPPORT
      ),
      1_764_149_460,
      "customers"
    ),
  ],
  inFlight: [
    {
      ask: usage,
      tracking: tracking(usage, {
        stage: "claimed",
        working: true,
        issue: { identifier: "DATA-418" },
      }),
    },
    {
      ask: csv,
      shippedAt: iso(NOW - 20 * 60),
      tracking: tracking(csv, {
        stage: "shipped",
        pullRequest: {
          url: "https://github.com/autumn/app/pull/1284",
          number: 1284,
          repo: "autumn/app",
          merged: true,
        },
        draft: { draftId: "chdr_csv_export" },
        issue: { identifier: "DATA-412" },
      }),
    },
    {
      ask: invoice,
      tracking: tracking(invoice, {
        stage: "told",
        pullRequest: {
          url: "https://github.com/autumn/app/pull/1171",
          number: 1171,
          repo: "autumn/app",
          merged: true,
        },
        draft: {
          draftId: "chdr_invoice",
          sentAt: "2025-11-26T15:00:00.000Z",
        },
      }),
    },
  ],
  setup: steps(3),
  settings: SETTINGS,
});

const EMPTY = decodeModel({
  workspaceName: "Autumn",
  updatedAt: iso(NOW),
  counts: { yours: 0, customers: 0, urgent: 0 },
  yours: [],
  customers: [],
  inFlight: [],
  setup: steps(2),
  settings: SETTINGS,
});

const blockIds = (view: HomeView) => view.blocks.map((block) => block.block_id);

describe("renderHome", () => {
  test("reproduces the populated Home fixture", async () => {
    expect(renderHome(MODEL, LINKS)).toEqual(decodeHome(await fixture("home")));
  });

  test("HM-08: empty Owed reproduces the Nothing owed yet fixture", async () => {
    const view = renderHome(EMPTY, LINKS);
    expect(view).toEqual(decodeHome(await fixture("home-empty")));
    expect(JSON.stringify(view)).toContain(
      "New asks show up here as they arrive."
    );
  });

  test("HM-07: a non-member gets the one Sign in with Slack section", async () => {
    const view = renderSignedOut(LINKS);
    expect(view).toEqual(decodeHome(await fixture("home-signed-out")));
    expect(view.blocks).toHaveLength(1);
  });

  test("Setup is left out once every step is done, In flight when empty", () => {
    const ids = blockIds(renderHome({ ...EMPTY, setup: steps(5) }, LINKS));
    expect(ids).not.toContain("setup");
    expect(ids).not.toContain("flight");
    expect(ids).toContain("settings");
  });

  test("more asks than rows link to the rest in Avazal", () => {
    const view = renderHome(
      { ...MODEL, counts: { yours: 9, customers: 2, urgent: 0 } },
      LINKS
    );
    const more = view.blocks.find(
      (block) => block.block_id === "owed-yours-more"
    );
    expect(JSON.stringify(more)).toContain(
      "<https://avazal.com/w/chat?view=owed|6 more in Avazal>"
    );
    expect(blockIds(view)).not.toContain("owed-customers-more");
  });

  test("the default agent select starts on the member's pick", () => {
    const view = renderHome(
      {
        ...MODEL,
        settings: {
          ...MODEL.settings,
          defaultAgent: MODEL.settings.agents[1]?.pick ?? "avazal",
        },
      },
      LINKS
    );
    expect(JSON.stringify(view)).toContain(
      '"initial_option":{"text":{"type":"plain_text","text":"Codex"'
    );
  });

  test("an agent pick too long for an option value is left out", () => {
    const long = {
      name: "Long",
      pick: MODEL.settings.agents[0]?.pick ?? {
        connectionId: "acred_x",
        targetId: null,
      },
    };
    const view = renderHome(
      {
        ...MODEL,
        settings: {
          ...MODEL.settings,
          agents: [
            { ...long, pick: { ...long.pick, targetId: "t".repeat(90) } },
          ],
        },
      },
      LINKS
    );
    expect(isHome(view)).toBe(true);
    expect(JSON.stringify(view)).not.toContain('"text":"Long"');
  });
});

const agentPick = FastCheck.record({
  connectionId: FastCheck.stringMatching(/^acred_[a-z0-9]{1,40}$/),
  targetId: FastCheck.option(FastCheck.string({ maxLength: 60 }), {
    nil: null,
  }),
});

const owedItem = (group: "yours" | "customers") =>
  FastCheck.record({
    ref: FastCheck.record({
      source: FastCheck.constant("chat"),
      conversationId: FastCheck.constantFrom("chcv_a", "chcv_a", "chcv_b"),
      id: FastCheck.constantFrom("1.0001", "1.0001", "2.0002"),
    }),
    conversationName: hostileText(),
    conversationKind: FastCheck.constantFrom(
      "channel",
      "private",
      "dm",
      "group",
      "self"
    ),
    permalink: FastCheck.oneof(
      FastCheck.constant("https://avazal.slack.com/archives/C1/p10001"),
      hostileText()
    ),
    author: FastCheck.record({
      name: hostileText(),
      external: FastCheck.boolean(),
      workspace: hostileText(),
    }),
    preview: hostileText().map((text) => text.slice(0, 280)),
    askedAt: FastCheck.integer({ min: 0, max: NOW }).map(iso),
    group: FastCheck.constant(group),
    reason: FastCheck.constant("direct"),
    urgent: FastCheck.boolean(),
    stage: FastCheck.constant("open"),
  });

const inFlight = FastCheck.record({
  ask: owedItem("yours"),
  stage: FastCheck.constantFrom("claimed", "shipped", "told"),
  working: FastCheck.boolean(),
  drafted: FastCheck.boolean(),
  issue: hostileText(),
}).map(({ ask: item, stage, working, drafted, issue }) => ({
  ask: item,
  tracking: {
    ref: item.ref,
    stage,
    working,
    pullRequest: {
      url: "https://github.com/a/b/pull/1",
      number: 1,
      repo: "a/b",
      merged: true,
    },
    issue: { identifier: issue },
    ...(drafted ? { draft: { draftId: "chdr_x" } } : {}),
  },
}));

const anyModel = FastCheck.record({
  workspaceName: hostileText(),
  yours: FastCheck.array(owedItem("yours"), { maxLength: 5 }),
  customers: FastCheck.array(owedItem("customers"), { maxLength: 5 }),
  inFlight: FastCheck.array(inFlight, { maxLength: 5 }),
  done: FastCheck.integer({ min: 0, max: 5 }),
  urgentDm: FastCheck.boolean(),
  agents: FastCheck.array(
    FastCheck.record({ name: hostileText(), pick: agentPick }),
    { maxLength: 99 }
  ),
  extra: FastCheck.nat({ max: 10_000 }),
  customersExtra: FastCheck.nat({ max: 10_000 }),
}).map((drawn) =>
  decodeModel({
    workspaceName: drawn.workspaceName,
    updatedAt: iso(NOW),
    counts: {
      yours: drawn.yours.length + drawn.extra,
      customers: drawn.customers.length + drawn.customersExtra,
      urgent: 0,
    },
    yours: drawn.yours,
    customers: drawn.customers,
    inFlight: drawn.inFlight,
    setup: steps(drawn.done),
    settings: { ...SETTINGS, urgentDm: drawn.urgentDm, agents: drawn.agents },
  })
);

describe("renderHome property", () => {
  test("HM-09: the largest Home stays schema-valid, under 100 blocks, and points the rest to Avazal", () => {
    assertProperty(
      FastCheck.property(anyModel, (model) => {
        const view = renderHome(model, LINKS);
        expect(view.blocks.length).toBeLessThanOrEqual(100);
        expect(isHome(view)).toBe(true);
        for (const group of ["yours", "customers"] as const) {
          const hidden = model.counts[group] - model[group].length;
          const more = view.blocks.find(
            (block) => block.block_id === `owed-${group}-more`
          );
          expect(
            JSON.stringify(more ?? null).includes(`${hidden} more in Avazal`)
          ).toBe(model[group].length > 0 && hidden > 0);
        }
      })
    );
  });

  test("UX-08: block_id and action_id are unique in every view, even for repeated asks", () => {
    assertProperty(
      FastCheck.property(anyModel, (model) => {
        const view = renderHome(model, LINKS);
        const ids = blockIds(view).filter((id) => id !== undefined);
        expect(new Set(ids).size).toBe(ids.length);
        const actions =
          JSON.stringify(view).match(/"action_id":"[^"]*"/g) ?? [];
        expect(new Set(actions).size).toBe(actions.length);
      })
    );
  });
});

describe("renderWelcome", () => {
  test("reproduces the welcome DM fixture", async () => {
    expect(
      renderWelcome(
        {
          firstName: "Charlie",
          workspaceName: "Autumn",
          homeUrl: slackHomeUrl("T0CB9435L4X", "A0CBAVAZAL1"),
        },
        LINKS
      )
    ).toEqual(decodeMessage(await fixture("dm-welcome")));
  });

  test("without an app id the Open Home button is left out", () => {
    const message = renderWelcome(
      { firstName: undefined, workspaceName: "Autumn", homeUrl: undefined },
      LINKS
    );
    expect(message.text).toBe("Hi, Avazal is set up in Autumn.");
    expect(JSON.stringify(message)).not.toContain("link:open-home");
  });
});
