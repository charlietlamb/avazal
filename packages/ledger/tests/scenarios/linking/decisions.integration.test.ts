import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect } from "effect";
import { rows } from "../../support/test-store";
import { createIssue } from "../harness/linear-steps";
import { decide } from "../harness/link-steps";
import { scenarioLayer } from "../harness/scenario-layer";
import { edit, say } from "../harness/slack-steps";
import { type Org, syntheticOrg } from "../harness/synthetic-org";
import { linksOf } from "./link-quality";

const TICKET = "linear:ENG-409";
const SUPPORT = { in: "support" as const };

const together = (org: Org, a: string, b: string) =>
  Effect.map(
    rows<{ joined: boolean }>(sql`
      select exists (
        select 1 from ledger.work_members x join ledger.work_members y
          on y.org_id = x.org_id and y.work_id = x.work_id and y.until_seq is null
        where x.org_id = ${org.id} and x.until_seq is null
          and x.subject = ${a} and y.subject = ${b}) as joined`),
    ([row]) => row?.joined === true
  );

const linksBetween = (org: Org, from: string) =>
  Effect.map(linksOf(org), (links) =>
    links.filter((link) => link.from === from && link.to === TICKET)
  );

const decideAll = (
  org: Org,
  from: string,
  tier: "confirmed" | "rejected",
  op?: "retract"
) =>
  Effect.gen(function* () {
    const all = yield* rows<{ from_ref: string; rel: string }>(sql`
      select distinct g.from_ref, g.rel from ledger.edges g
      join ledger.events e on e.org_id = g.org_id and e.id = g.from_ref
      where g.org_id = ${org.id} and e.subject = ${from} and g.to_ref = ${TICKET}`);
    yield* Effect.forEach(all, ({ from_ref, rel }) =>
      decide(org, {
        from: from_ref,
        to: TICKET,
        rel,
        tier,
        by: "charlie",
        ...(op ? { op } : {}),
      })
    );
    yield* org.transport.settle;
  });

it.live(scenarioLayer)("human link decisions", (test) => {
  test.effect(
    "a rejected link stays out through new replies, re-derivation and undo restores it",
    () =>
      Effect.gen(function* () {
        const org = yield* syntheticOrg("decide");
        yield* createIssue(org, "globex", "charlie", "maya", { day: 1 });
        const root = yield* say(
          org,
          "ines",
          "Globex CSV export is short again, ENG-409",
          {
            ...SUPPORT,
            at: { day: 3, hour: 9 },
          }
        );
        yield* org.transport.settle;
        expect(yield* together(org, root.subject, TICKET)).toBe(true);

        yield* decideAll(org, root.subject, "rejected");
        expect(yield* together(org, root.subject, TICKET)).toBe(false);
        expect((yield* linksBetween(org, root.subject)).length).toBe(0);

        yield* say(org, "dan", "Still seeing ENG-409 on their 12k file", {
          ...SUPPORT,
          at: { day: 3, hour: 10 },
          thread: root,
        });
        yield* org.transport.settle;
        expect(yield* together(org, root.subject, TICKET)).toBe(false);
        expect((yield* linksBetween(org, root.subject)).length).toBe(0);

        yield* decideAll(org, root.subject, "confirmed", "retract");
        expect(yield* together(org, root.subject, TICKET)).toBe(true);
      })
  );

  test.effect(
    "an edit that drops the key unlinks a machine link but keeps a confirmed one",
    () =>
      Effect.gen(function* () {
        const org = yield* syntheticOrg("decide-edit");
        yield* createIssue(org, "globex", "charlie", "maya", { day: 1 });
        const at = (hour: number) => ({ ...SUPPORT, at: { day: 3, hour } });
        const kept = yield* say(
          org,
          "ines",
          "Globex CSV export is short, ENG-409",
          at(9)
        );
        const dropped = yield* say(
          org,
          "dan",
          "Lunch is here, also ENG-409",
          at(9)
        );
        yield* org.transport.settle;
        yield* decideAll(org, kept.subject, "confirmed");

        yield* edit(org, kept, "Globex CSV export is short", at(11));
        yield* edit(org, dropped, "Lunch is here", at(11));
        yield* org.transport.settle;

        expect(yield* together(org, kept.subject, TICKET)).toBe(true);
        expect(yield* together(org, dropped.subject, TICKET)).toBe(false);
        expect((yield* linksBetween(org, dropped.subject)).length).toBe(0);
      })
  );
});
