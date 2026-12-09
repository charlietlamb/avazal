import { expect } from "bun:test";
import { LedgerDatabase } from "@avazal/ledger/db/ledger-database";
import { personOf } from "@avazal/ledger/schema/person-of";
import { seqWrite } from "@avazal/ledger/store/watermark";
import { it } from "@avazal/testing/effect-test";
import { eventually } from "@avazal/testing/eventually";
import { sql } from "drizzle-orm";
import { Effect, Predicate } from "effect";
import { client, Harness, workspaceSession } from "./support/harness";
import { addSource, appendEvents, call, mcp } from "./support/ledger-calls";

const PR = "github:acme/app/pull/7";
const DEPLOY = "github:acme/app/deployments/7";
const THREAD = "slack:T1:C2:2.0";
const ASK = `ask_${"d".repeat(26)}`;
const JIM = "slack:user:T1:UJIM";
const JIM_BOB = "slack:user:T1:UJB";
const ME = "slack:user:T1:UME";
const JIM_PERSON = "per_jim";

const said = (actor: string, actorName: string) => ({
  actor,
  data: { actorName },
});

const seed = (orgId: string, userId: string) =>
  Effect.gen(function* () {
    yield* addSource(orgId);
    const session = { orgId, userId };
    yield* appendEvents(session, [
      {
        type: "github.pull_request.opened",
        subject: PR,
        title: "Add dark mode toggle",
        ...said(JIM, "Jim Halpert"),
        refs: [],
      },
      {
        type: "github.deployment.success",
        subject: DEPLOY,
        title: "Deployed acme/app to production",
        actor: "github:bot:deployer[bot]",
        refs: [],
      },
      {
        type: "slack.message.posted",
        subject: "slack:T1:C1:1.0",
        title: "Anyone up for lunch?",
        ...said(JIM_BOB, "Jim Bob"),
        refs: [],
      },
    ]);
    const asked = yield* appendEvents(session, [
      {
        type: "slack.message.posted",
        subject: THREAD,
        title: "Can you review the dark mode PR?",
        ...said(JIM, "Jim Halpert"),
        refs: [],
      },
    ]);
    const db = yield* LedgerDatabase;
    const workId = yield* eventually(
      Effect.promise(async () => {
        const { rows } = await db.execute<{ work_id: string }>(
          sql`select work_id from ledger.work_members where org_id = ${orgId} and subject = ${PR} and kind = 'part_of' and until_seq is null`
        );
        return rows[0]?.work_id;
      }),
      Predicate.isString
    ).pipe(Effect.flatMap(Effect.fromNullable), Effect.orDie);
    return yield* Effect.promise(() =>
      seqWrite(db, orgId, async (tx) => {
        const { rows } = await tx.execute(
          sql`select nextval('ledger.seq')::int as seq`
        );
        const seq = Number(rows[0]?.seq);
        for (const statement of [
          sql`insert into ledger.work_members (org_id, subject, work_id, kind, seq) values (${orgId}, ${DEPLOY}, ${workId}, 'touches', ${seq})`,
          sql`insert into ledger.identities (org_id, actor, person_id, tier, confidence, applied, seq) values (${orgId}, ${JIM}, ${JIM_PERSON}, 'verified', 1, true, ${seq}), (${orgId}, ${ME}, ${personOf(userId)}, 'verified', 1, true, ${seq})`,
          sql`insert into ledger.asks (org_id, id, root, addressee, asker, kind, reason, first_event_id, last_event_id, last_asked_at, seq) values (${orgId}, ${ASK}, ${THREAD}, ${ME}, ${JIM}, 'reply', 'mention', ${asked}, ${asked}, now(), ${seq})`,
        ]) {
          await tx.execute(statement);
        }
        return { seq, result: workId };
      })
    );
  });

it.live(Harness, 120_000)("ledger mcp answers an agent's questions", (it) => {
  it.effect("what is Jim on, did dark mode ship, what needs me", () =>
    Effect.gen(function* () {
      const send = yield* client;
      const session = yield* workspaceSession("agent@ledger.test");
      const workId = yield* seed(session.orgId, session.userId);
      const created = yield* call(
        send,
        "keys.create",
        { name: "agent", scopes: ["ledger:read"] },
        session
      );
      const transcript: { tool: string; arguments: object; result: unknown }[] =
        [];
      const ask = (tool: string, args: object) =>
        Effect.map(
          mcp(send, created.body.secret, "tools/call", {
            name: tool,
            arguments: args,
          }),
          ({ body }) => {
            expect([tool, body.result.isError]).toEqual([tool, false]);
            const result = JSON.parse(body.result.content[0].text);
            transcript.push({ tool, arguments: args, result });
            return result;
          }
        );

      const jim = yield* ask("people_find", { name: "jim" });
      expect(jim.match).toBe("candidates");
      expect(jim.people.map((person: { name: string }) => person.name)).toEqual(
        ["Jim Bob", "Jim Halpert"]
      );
      const halpert = jim.people.find(
        (person: { personId?: string }) => person.personId === JIM_PERSON
      );
      const timeline = yield* ask("timeline_get", { person: halpert.personId });
      expect(timeline.items).toMatchObject([
        { _tag: "subject", subject: THREAD },
        { _tag: "work", work: { id: workId } },
      ]);

      const listed = yield* ask("work_list", { q: "dark mode" });
      expect(listed.items).toMatchObject([
        { item: { id: workId }, board: "shipped" },
      ]);
      const work = yield* ask("entities_get", {
        ref: { kind: "work", id: workId },
      });
      expect(work.entity).toMatchObject({
        board: "shipped",
        members: expect.arrayContaining([
          expect.objectContaining({ subject: DEPLOY, kind: "touches" }),
        ]),
      });
      const deployed = yield* ask("events_search", {
        typePrefix: "github.deployment.",
      });
      expect(deployed.items).toMatchObject([{ subject: DEPLOY }]);

      const inbox = yield* ask("inbox_list", { group: "needsYou" });
      expect(inbox.counts).toEqual({ needsYou: 1, waiting: 0, hidden: 0 });
      const opened = yield* ask("entities_get", {
        ref: { kind: "ask", id: inbox.items[0].ask },
      });
      expect(opened.entity).toMatchObject({
        title: "Can you review the dark mode PR?",
        item: { ask: ASK },
        thread: [expect.objectContaining({ actor: JIM })],
      });

      const out = process.env.MCP_TRANSCRIPT;
      if (out) {
        yield* Effect.promise(() =>
          Bun.write(out, JSON.stringify(transcript, null, 2))
        );
      }
    })
  );
});
