import { expect } from "bun:test";
import { Inbox } from "@avazal/ai/services/inbox";
import { Database } from "@avazal/db/client";
import { chatMessage } from "@avazal/db/schema";
import { DEMO_PATHS } from "@avazal/schema/dev/demo-triggers";
import { it } from "@avazal/testing/effect-test";
import { count } from "drizzle-orm";
import { Effect } from "effect";
import { makeFetch } from "../src/app";
import { seedChatFor } from "../src/dev/seed/chat/seed-chat";
import { seedTestOrg } from "../src/dev/seed/test-org";
import { apiHarness } from "./api-client";
import { jobsSettled } from "./worker/jobs-settled";
import { API_ORIGIN, WEB_URL } from "./worker/worker-harness";

const call = (
  path: string,
  body: unknown,
  headers: Readonly<Record<string, string>> = { origin: WEB_URL }
) =>
  Effect.flatMap(makeFetch, (fetch) =>
    Effect.promise(async () => {
      const response = await fetch(
        new Request(`${API_ORIGIN}${path}`, {
          method: "POST",
          headers: { "content-type": "application/json", ...headers },
          body: JSON.stringify(body),
        })
      );
      const text = await response.text();
      return {
        status: response.status,
        body: text.startsWith("{") ? JSON.parse(text) : text,
      };
    })
  ).pipe(Effect.scoped);

const chatMessages = Effect.flatMap(Database, (db) =>
  Effect.promise(async () => {
    const [row] = await db.select({ total: count() }).from(chatMessage);
    return row?.total ?? 0;
  })
);

it.live(apiHarness({ enabled: true }), 60_000)("demo triggers", (it) => {
  it.effect("lists every event with its presets and the stories", () =>
    Effect.gen(function* () {
      const listed = yield* call(DEMO_PATHS.catalogue, {});

      expect(listed.status).toBe(200);
      expect(
        listed.body.events.map(({ event }: { event: string }) => event)
      ).toEqual([
        "email",
        "message",
        "reply",
        "dm",
        "reaction",
        "typing",
        "edit",
        "file",
      ]);
      expect(listed.body.stories.length).toBeGreaterThan(0);
    })
  );

  it.effect("an email preset syncs into the inbox", () =>
    Effect.gen(function* () {
      const owner = yield* seedTestOrg;
      const inbox = yield* Inbox;

      const fired = yield* call(DEMO_PATHS.trigger, {
        event: "email",
        preset: "term-sheet",
      });
      yield* jobsSettled;
      const pages = yield* Effect.forEach(
        ["needs_reply", "updates", "other"] as const,
        (tab) =>
          Effect.orDie(
            inbox.page(owner, { tab, folder: undefined, limit: 100 })
          )
      );

      expect(fired).toEqual({
        status: 200,
        body: {
          event: "email",
          summary: expect.stringContaining("Revised term sheet"),
        },
      });
      expect(
        pages.flatMap(({ threads }) => threads.map(({ subject }) => subject))
      ).toContain("Revised term sheet");
    })
  );

  it.effect("a Slack message is ingested into the sandbox workspace", () =>
    Effect.gen(function* () {
      yield* seedChatFor(yield* seedTestOrg, "canonical");
      const before = yield* chatMessages;

      const fired = yield* call(DEMO_PATHS.trigger, {
        event: "message",
        args: {
          channel: "#eng",
          from: "Daniel Ortiz",
          text: "Deploy is green",
        },
      });

      expect(fired).toEqual({
        status: 200,
        body: { event: "message", summary: expect.stringContaining("#eng") },
      });
      expect(yield* chatMessages).toBe(before + 1);
    })
  );

  it.effect("an unknown preset is a 400 with a reason", () =>
    Effect.gen(function* () {
      yield* seedTestOrg;

      const fired = yield* call(DEMO_PATHS.trigger, {
        event: "dm",
        preset: "nobody",
      });

      expect(fired).toEqual({
        status: 400,
        body: { error: 'no dm preset "nobody"' },
      });
    })
  );

  it.effect("a request from off this machine is refused", () =>
    Effect.gen(function* () {
      const fired = yield* call(
        DEMO_PATHS.trigger,
        { event: "dm" },
        { origin: "https://abc.trycloudflare.com" }
      );

      expect(fired.status).toBe(403);
    })
  );
});

it.live(apiHarness({ enabled: false }), 60_000)("demo triggers off", (it) => {
  it.effect("the control endpoint is not registered", () =>
    Effect.gen(function* () {
      yield* seedTestOrg;
      const before = yield* chatMessages;

      const listed = yield* call(DEMO_PATHS.catalogue, {});
      const fired = yield* call(DEMO_PATHS.trigger, { event: "message" });

      expect(listed.status).toBe(404);
      expect(fired.status).toBe(404);
      expect(yield* chatMessages).toBe(before);
    })
  );
});
