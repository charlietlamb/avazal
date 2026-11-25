import { expect } from "bun:test";
import { makeJevMemory } from "@avazal/ai/services/jev/jev-memory";
import { contactList } from "@avazal/contacts/repositories/contacts/contact-summaries";
import { Database } from "@avazal/db/client";
import { mailClassification, mailDraft, mailMessage } from "@avazal/db/schema";
import { external } from "@avazal/fixtures/story";
import { DEMO_API_PATH, type DemoState } from "@avazal/schema/dev/demo";
import { it } from "@avazal/testing/effect-test";
import { eventually } from "@avazal/testing/eventually";
import { eq, like } from "drizzle-orm";
import { Effect, Layer } from "effect";
import { makeFetch } from "../src/app";
import { demoMailbox } from "../src/dev/demo-owner";
import { seedScenario } from "../src/dev/seed/scenarios";
import { seedOrgWith, seedTestOrg } from "../src/dev/seed/test-org";
import { apiHarness, UnusedPushVerifier } from "./api-client";
import {
  API_ORIGIN,
  classifyingWorkerHarness,
  WEB_URL,
} from "./worker/worker-harness";

const demoClient = Effect.map(
  makeFetch,
  (fetch) =>
    (
      method: "GET" | "POST",
      name: string,
      body?: unknown,
      headers: Readonly<Record<string, string>> = {}
    ) =>
      Effect.promise(async () => {
        const response = await fetch(
          new Request(`${API_ORIGIN}${DEMO_API_PATH}/${name}`, {
            method,
            headers: { origin: WEB_URL, ...headers },
            ...(body === undefined ? {} : { body: JSON.stringify(body) }),
          })
        );
        return {
          status: response.status,
          body: (await response.json().catch(() => null)) as Record<
            string,
            unknown
          > | null,
        };
      })
);

const sandboxMessages = Effect.flatMap(Database, (db) =>
  Effect.promise(() =>
    db
      .select({
        id: mailMessage.id,
        threadId: mailMessage.threadId,
        tab: mailClassification.tab,
      })
      .from(mailMessage)
      .leftJoin(
        mailClassification,
        eq(mailClassification.messageId, mailMessage.id)
      )
      .where(like(mailMessage.providerMessageId, "sandbox_msg%"))
  )
);

const draftsOf = (threadId: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({ status: mailDraft.statusTag })
        .from(mailDraft)
        .where(eq(mailDraft.threadId, threadId))
    )
  );

const contactOf = (email: string) =>
  Effect.gen(function* () {
    const owner = yield* demoMailbox;
    const listed = yield* (yield* contactList)(owner, 1000);
    return listed.find((summary) => summary.email === email);
  });

const asksForReply = makeJevMemory((request) =>
  Object.fromEntries(
    Object.keys(request.questions).map((key) => [
      key,
      key === "needs_reply" || key === "from_person" ? 0.9 : 0.05,
    ])
  )
);

it.live(
  classifyingWorkerHarness(asksForReply.layer, { enabled: true }).pipe(
    Layer.provideMerge(UnusedPushVerifier)
  ),
  60_000
)("demo email triggers", (it) => {
  it.effect(
    "an email preset syncs through the sandbox mailbox, is classified and drafted",
    () =>
      Effect.gen(function* () {
        yield* seedTestOrg;
        const demo = yield* demoClient;
        const seeded = new Set((yield* sandboxMessages).map(({ id }) => id));

        const fired = yield* demo("POST", "fire", { preset: "email-investor" });
        const synced = yield* eventually(
          Effect.map(sandboxMessages, (rows) =>
            rows.find(({ id, tab }) => !seeded.has(id) && tab !== null)
          ),
          (row) => row !== undefined
        );
        const drafts = yield* eventually(
          draftsOf(synced?.threadId ?? ""),
          (rows) => rows.some(({ status }) => status === "Ready")
        );

        expect(fired.status).toBe(200);
        expect(synced?.tab).toBe("needs_reply");
        expect(drafts.map(({ status }) => status)).toContain("Ready");
      }).pipe(Effect.scoped)
  );

  it.effect(
    "a trigger email keeps its sender's demo portrait and title through contact refreshes",
    () =>
      Effect.gen(function* () {
        const cases = seedScenario("demo");
        if (cases === undefined) {
          return yield* Effect.dieMessage("demo scenario is not registered");
        }
        yield* seedOrgWith(cases);
        const demo = yield* demoClient;
        const { james } = external;
        const profiled = (
          contact: { photoUrl: string | null; title: string | null } | undefined
        ) =>
          contact?.photoUrl === james.avatar && contact.title === james.title;

        yield* demo("POST", "fire", { preset: "email-investor" });
        const first = yield* eventually(contactOf(james.email), profiled);
        yield* demo("POST", "fire", { preset: "email-investor" });
        const refreshed = yield* eventually(
          contactOf(james.email),
          (contact) =>
            profiled(contact) &&
            (contact?.lastInteractionAt?.getTime() ?? 0) >
              (first?.lastInteractionAt?.getTime() ?? 0)
        );

        expect(profiled(first)).toBe(true);
        expect(profiled(refreshed)).toBe(true);
        expect(refreshed?.lastInteractionAt?.getTime()).toBeGreaterThan(
          first?.lastInteractionAt?.getTime() ?? 0
        );
      }).pipe(Effect.scoped)
  );
});

it.live(apiHarness({ enabled: true }), 60_000)("demo triggers", (it) => {
  it.effect("lists presets and steps a picked scenario with next", () =>
    Effect.gen(function* () {
      yield* seedTestOrg;
      const demo = yield* demoClient;
      const presets = yield* demo("GET", "presets");
      const picked = yield* demo("POST", "scenario", {
        name: "investor-follow-up",
      });
      const stepped = yield* demo("POST", "next");

      expect(presets.status).toBe(200);
      expect(presets.body?.presets).toContainEqual(
        expect.objectContaining({ name: "email-investor", surface: "Email" })
      );
      expect(picked.status).toBe(200);
      expect(stepped.body as DemoState | null).toMatchObject({
        scenario: "investor-follow-up",
        position: 1,
        playing: false,
      });
    }).pipe(Effect.scoped)
  );

  it.effect("rejects unknown presets and malformed bodies", () =>
    Effect.gen(function* () {
      const demo = yield* demoClient;
      const unknown = yield* demo("POST", "fire", { preset: "nope" });
      const malformed = yield* demo("POST", "fire", { preset: 42 });

      expect(unknown.status).toBe(409);
      expect(unknown.body).toEqual({ error: "unknown preset nope" });
      expect(malformed.status).toBe(400);
    }).pipe(Effect.scoped)
  );

  it.effect("refuses requests that did not come from this machine", () =>
    Effect.gen(function* () {
      const demo = yield* demoClient;
      const remote = yield* demo(
        "POST",
        "fire",
        { preset: "email-investor" },
        { "x-forwarded-for": "203.0.113.9" }
      );

      expect(remote.status).toBe(403);
    }).pipe(Effect.scoped)
  );
});

it.live(apiHarness({ enabled: false }), 60_000)(
  "demo triggers without the sandbox",
  (it) => {
    it.effect("no demo route is registered", () =>
      Effect.gen(function* () {
        const demo = yield* demoClient;
        const responses = yield* Effect.all([
          demo("GET", "presets"),
          demo("GET", "state"),
          demo("POST", "fire", { preset: "email-investor" }),
          demo("POST", "next"),
        ]);

        expect(responses.map(({ status }) => status)).toEqual([
          404, 404, 404, 404,
        ]);
      }).pipe(Effect.scoped)
    );
  }
);
