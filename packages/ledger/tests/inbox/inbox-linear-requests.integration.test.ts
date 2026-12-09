import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect, Layer } from "effect";
import { linkerServices, linkUp } from "../support/test-linker";
import { createdIds, rows, seedSource, withStore } from "../support/test-store";
import { derive, message, stamp, ticket, write } from "../work/work-support";
import {
  ask,
  askId,
  CHARLIE,
  group,
  inboxServices,
  join,
  MAYA,
} from "./inbox-support";

const layer = withStore(Layer.merge(inboxServices, linkerServices));
const SLACK = "src_request_slack";
const LOCAL = "src_request_acme";
const FOREIGN = "src_request_other";
const SUBJECT = ticket(1);
const URL = "https://linear.app/acme/issue/ENG-1";
const OTHER_URL = "https://linear.app/other/issue/ENG-1";
const OPENED_AT = "2026-12-01T10:00:00Z";
const ASKED_AT = "2026-12-01T10:10:00Z";
const COMPLETED_AT = "2026-12-01T10:15:00Z";

const activeMentions = (org: string, event: string) =>
  rows<{ to_ref: string }>(sql`select to_ref from ledger.edges
    where org_id = ${org} and from_ref = ${event}
      and rel = 'mentions' and until_seq is null`);

const request = (org: string, citation: string) =>
  Effect.gen(function* () {
    yield* join(org, CHARLIE);
    yield* seedSource(org, SLACK, "slack");
    const [event = ""] = createdIds(
      yield* write(
        org,
        message(1),
        "slack.message.posted",
        { teamId: "T1", mentions: ["UCHARLIE"] },
        SLACK,
        {
          actor: MAYA,
          at: ASKED_AT,
          text: `<@UCHARLIE> could you close ${citation}`,
        }
      )
    );
    yield* ask(org, { id: askId(1), event, root: message(1) });
    yield* linkUp(org);
    yield* derive(org, 0);
    return event;
  });

it.live(layer)("workspace-scoped Linear Inbox requests", (test) => {
  for (const [kind, citation, competingSource, competingUrl] of [
    ["key", "ENG-1", FOREIGN, OTHER_URL],
    ["exact_url", URL, FOREIGN, OTHER_URL],
    ["late", "ENG-1", FOREIGN, OTHER_URL],
    ["shared_source", "ENG-1", LOCAL, OTHER_URL],
    ["shared_workspace_url", URL, LOCAL, URL],
  ] as const) {
    test.effect(`a competing Linear issue prevents attachment (${kind})`, () =>
      Effect.gen(function* () {
        const org = `org_linear_request_collision_${kind}`;
        yield* stamp(
          org,
          SUBJECT,
          { state: "started", linearId: "local" },
          LOCAL,
          {
            at: OPENED_AT,
            url: URL,
          }
        );

        const competing = (state: "started" | "completed", at: string) =>
          stamp(
            org,
            SUBJECT,
            {
              state,
              linearId: kind === "shared_source" ? "local" : "other",
            },
            competingSource,
            { at, url: competingUrl }
          );
        if (kind !== "late") {
          yield* competing("started", OPENED_AT);
        }

        const event = yield* request(org, citation);

        if (kind === "late") {
          const [attached] = yield* group(org, CHARLIE, "needsYou");
          expect(attached?.chain).toBeDefined();
        } else {
          expect(yield* activeMentions(org, event)).toEqual([]);
        }

        yield* competing("completed", COMPLETED_AT);
        if (kind === "late") {
          expect(yield* group(org, CHARLIE, "done")).toEqual([]);
        }
        yield* linkUp(org);
        yield* derive(org, 0);

        expect(yield* activeMentions(org, event)).toEqual([]);

        expect(yield* group(org, CHARLIE, "done")).toEqual([]);
        const [open] = yield* group(org, CHARLIE, "needsYou");
        expect(open?.ask).toBe(askId(1));
        expect(open?.chain).toBeUndefined();
      })
    );
  }

  for (const [kind, citation] of [
    ["bare", "ENG-1"],
    ["foreign", `ENG-1 (${OTHER_URL})`],
    ["exact", `ENG-1 (${URL})`],
  ] as const) {
    test.effect(`distinct Linear subjects with the same key (${kind})`, () =>
      Effect.gen(function* () {
        const org = `org_linear_distinct_${kind}`;
        yield* stamp(org, SUBJECT, { state: "started", key: "ENG-1" }, LOCAL, {
          at: OPENED_AT,
          url: URL,
        });
        yield* stamp(
          org,
          "linear:other/ENG-1",
          { state: "started", key: "ENG-1" },
          FOREIGN,
          {
            at: OPENED_AT,
            url: OTHER_URL,
          }
        );
        const event = yield* request(org, citation);
        expect(yield* activeMentions(org, event)).toEqual(
          kind === "exact" ? [{ to_ref: SUBJECT }] : []
        );
        yield* stamp(
          org,
          "linear:other/ENG-1",
          { state: "completed", key: "ENG-1" },
          FOREIGN,
          {
            at: COMPLETED_AT,
            url: OTHER_URL,
          }
        );
        yield* derive(org, 0);

        expect(yield* group(org, CHARLIE, "done")).toEqual([]);
        const [open] = yield* group(org, CHARLIE, "needsYou");
        expect(open?.ask).toBe(askId(1));
        expect(open?.chain?.key).toBe(kind === "exact" ? "ENG-1" : undefined);

        if (kind === "exact") {
          yield* stamp(
            org,
            SUBJECT,
            { state: "completed", key: "ENG-1" },
            LOCAL,
            {
              at: "2026-12-01T10:20:00Z",
              url: URL,
            }
          );
          yield* derive(org, 0);
          const [done] = yield* group(org, CHARLIE, "done");
          expect(done?.ask).toBe(askId(1));
        }
      })
    );
  }

  test.effect(
    "a same-source completion must match the cited issue before relinking",
    () =>
      Effect.gen(function* () {
        const org = "org_linear_request_same_source_completion";
        const local = { linearId: "local" };
        yield* stamp(org, SUBJECT, { ...local, state: "started" }, LOCAL, {
          at: OPENED_AT,
          url: URL,
        });
        const event = yield* request(org, URL);
        expect(yield* activeMentions(org, event)).toEqual([
          { to_ref: SUBJECT },
        ]);

        yield* stamp(
          org,
          SUBJECT,
          { state: "completed", linearId: "other" },
          LOCAL,
          {
            at: COMPLETED_AT,
            url: OTHER_URL,
          }
        );
        expect(yield* group(org, CHARLIE, "done")).toEqual([]);
        const [open] = yield* group(org, CHARLIE, "needsYou");
        expect(open?.ask).toBe(askId(1));
        expect(yield* activeMentions(org, event)).toEqual([
          { to_ref: SUBJECT },
        ]);

        const [resolution] = createdIds(
          yield* stamp(org, SUBJECT, { ...local, state: "completed" }, LOCAL, {
            at: "2026-12-01T10:20:00Z",
          })
        );
        const [done] = yield* group(org, CHARLIE, "done");
        expect(done?.cause).toMatchObject({
          _tag: "finished",
          event: { id: resolution },
        });
      })
  );

  test.effect(
    "an unresolved exact URL attaches when a later event supplies the workspace",
    () =>
      Effect.gen(function* () {
        const org = "org_linear_request_later_url";
        yield* stamp(
          org,
          SUBJECT,
          { state: "started", linearId: "local" },
          LOCAL,
          {
            at: OPENED_AT,
          }
        );
        const event = yield* request(org, URL);
        expect(yield* activeMentions(org, event)).toEqual([]);
        const [unattached] = yield* group(org, CHARLIE, "needsYou");
        expect(unattached?.ask).toBe(askId(1));
        expect(unattached?.chain).toBeUndefined();

        yield* stamp(
          org,
          SUBJECT,
          { state: "started", linearId: "local" },
          LOCAL,
          {
            at: "2026-12-01T10:12:00Z",
            url: URL,
          }
        );
        yield* linkUp(org);
        yield* derive(org, 0);

        expect(yield* activeMentions(org, event)).toEqual([
          { to_ref: SUBJECT },
        ]);
        const [open] = yield* group(org, CHARLIE, "needsYou");
        expect(open?.ask).toBe(askId(1));
        expect(open?.chain).toBeDefined();
        expect(yield* group(org, CHARLIE, "done")).toEqual([]);
      })
  );
});
