import { expect } from "bun:test";
import { BrainLinks } from "@avazal/ambient/services/brain-links";
import { Database } from "@avazal/db/client";
import { agentRun, ambientFeedback, brainLink } from "@avazal/db/schema";
import { Probability } from "@avazal/schema/ai/probability";
import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { ObjectId } from "@avazal/schema/refs/object-id";
import type { ObjectRef } from "@avazal/schema/refs/object-ref";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Effect } from "effect";
import { AmbientClassifier } from "../../src/services/ambient/ambient-classifier";
import {
  BrainHarness,
  HIDDEN_ISSUE,
  jev,
  LINEAR_WORKSPACE,
  scriptJev,
  workspace,
} from "./ambient-harness";

const ASK = `Any news on ENG-412? FOO-7 is unrelated, and see ${HIDDEN_ISSUE}`;
const FIRST = "export hangs on big CSVs in the dashboard";
const SECOND = "exporting a large CSV from the dashboard just spins forever";
const OTHER = "the login page shows a blank screen after the deploy";
const FAILED = "export is broken again, see ENG-412";
const REVIEW = "can someone review the billing migration before lunch";
const OTHER_REVIEW = "could someone sign off the new onboarding copy today";
const DONE = "done, merged";

const bug = (link: number) => ({
  message_type: { bug: 0.9, question: 0.05, request: 0.05 },
  is_incident: 0.2,
  asks_action: 0.3,
  link,
});

const classify = (
  organizationId: string,
  conversationId: ConversationId,
  messageId: ExternalId,
  attempt = 1
) =>
  Effect.flatMap(AmbientClassifier, (classifier) =>
    classifier.classifyAttempt(
      { _tag: "ClassifyChat", organizationId, conversationId, messageId },
      attempt
    )
  );

const messageRef = (
  conversationId: ConversationId,
  message: ExternalId
): ObjectRef => ({
  _tag: "Avazal",
  id: conversationId as string as ObjectId,
  message,
  thread: null,
});

const rowsOf = (organizationId: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select()
        .from(brainLink)
        .where(eq(brainLink.organizationId, organizationId))
        .orderBy(brainLink.createdAt)
    )
  );

const runsOf = (organizationId: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({ id: agentRun.id })
        .from(agentRun)
        .where(eq(agentRun.organizationId, organizationId))
    )
  );

it.live(BrainHarness, 60_000)("brain links", (it) => {
  it.effect(
    "known issue keys link once, unlinks stay undone, and hidden targets stay hidden",
    () =>
      Effect.gen(function* () {
        jev.reset();
        scriptJev({
          [ASK]: {
            message_type: { question: 0.9, other: 0.1 },
            is_incident: 0.01,
            asks_action: 0.6,
          },
        });
        const { admin, conversationId, post } = yield* workspace("brain-keys");
        const brain = yield* BrainLinks;
        const ask = yield* post("5.000100", ASK);
        const self = messageRef(conversationId, ask);

        yield* classify(admin.organizationId, conversationId, ask);
        const rows = yield* rowsOf(admin.organizationId);
        expect(rows.map((row) => [row.toKey, row.kind, row.basis])).toEqual([
          [`LinearIssue:${LINEAR_WORKSPACE}:ENG-412`, "about", "issue_key"],
          [
            `LinearIssue:${LINEAR_WORKSPACE}:${HIDDEN_ISSUE}`,
            "about",
            "issue_key",
          ],
        ]);

        const related = yield* brain.related(admin, [self]);
        const shown = [...related.values()].flat();
        expect(shown.map(({ basis, target }) => [basis, target.title])).toEqual(
          [["issue_key", `LinearIssue:${LINEAR_WORKSPACE}:ENG-412`]]
        );

        const label = {
          message: { source: "chat", conversationId, id: ask },
          type: "question",
          typeP: Probability.make(0.9),
          source: "jev",
          policyVersion: 1,
        } as const;
        const arrival = {
          label,
          direct: false,
          organizationId: admin.organizationId,
          text: ASK,
          threadId: null,
          urls: [],
        };
        yield* brain.connect(arrival);
        expect((yield* rowsOf(admin.organizationId)).length).toBe(2);

        const [link] = shown;
        yield* brain.unlink(admin, link?.id as never);
        expect(yield* brain.connect(arrival)).toHaveLength(1);
        expect((yield* brain.related(admin, [self])).size).toBe(0);
        expect(
          (yield* Effect.flip(brain.unlink(admin, link?.id as never)))._tag
        ).toBe("LinkNotFound");

        const feedback = yield* Effect.flatMap(Database, (db) =>
          Effect.promise(() =>
            db
              .select({ kind: ambientFeedback.kind })
              .from(ambientFeedback)
              .where(eq(ambientFeedback.organizationId, admin.organizationId))
          )
        );
        expect(feedback).toEqual([{ kind: "unlinked" }]);
        expect(yield* runsOf(admin.organizationId)).toEqual([]);
      })
  );

  it.effect(
    "a duplicate needs the model at 0.9 or more; a fallback label never links",
    () =>
      Effect.gen(function* () {
        jev.reset();
        scriptJev({
          [FIRST]: bug(0.1),
          [SECOND]: bug(0.95),
          [OTHER]: bug(0.6),
          [FAILED]: bug(0.99),
        });
        const { admin, conversationId, post } = yield* workspace("brain-fuzzy");
        const first = yield* post("6.000100", FIRST);
        const second = yield* post("6.000200", SECOND);
        const other = yield* post("6.000300", OTHER);
        const failed = yield* post("6.000400", FAILED);

        for (const id of [first, second, other]) {
          yield* classify(admin.organizationId, conversationId, id);
        }
        const fuzzy = (yield* rowsOf(admin.organizationId)).map((row) => [
          row.fromKey,
          row.toKey,
          row.kind,
          row.basis,
          row.confidence,
        ]);
        expect(fuzzy).toEqual([
          [
            `Avazal:${conversationId}@${second}`,
            `Avazal:${conversationId}@${first}`,
            "duplicate",
            "model",
            0.95,
          ],
        ]);

        jev.overloadNext(100);
        yield* Effect.flip(
          classify(admin.organizationId, conversationId, failed, 1)
        );
        expect(
          yield* classify(admin.organizationId, conversationId, failed, 3)
        ).toBe("labelled");
        jev.reset();
        expect(yield* rowsOf(admin.organizationId)).toHaveLength(1);
        expect(yield* runsOf(admin.organizationId)).toEqual([]);
      })
  );

  it.effect(
    "a plain thread reply answers the ask in its own thread, whatever its type",
    () =>
      Effect.gen(function* () {
        jev.reset();
        scriptJev({
          [REVIEW]: {
            message_type: { request: 0.9, other: 0.1 },
            is_incident: 0.01,
            asks_action: 0.9,
          },
          [OTHER_REVIEW]: {
            message_type: { request: 0.9, other: 0.1 },
            is_incident: 0.01,
            asks_action: 0.9,
          },
          [DONE]: {
            message_type: { other: 0.9, request: 0.1 },
            is_incident: 0.01,
            asks_action: 0.05,
            link: 0.95,
          },
        });
        const { admin, conversationId, post } =
          yield* workspace("brain-answers");
        const ask = yield* post("7.000100", REVIEW);
        const elsewhere = yield* post("7.000200", OTHER_REVIEW);
        const reply = yield* post("7.000300", DONE, { threadRoot: "7.000100" });
        const loose = yield* post("7.000400", DONE);
        for (const id of [ask, elsewhere, reply, loose]) {
          yield* classify(admin.organizationId, conversationId, id);
        }
        expect(
          (yield* rowsOf(admin.organizationId)).map((row) => [
            row.fromKey,
            row.toKey,
            row.kind,
            row.confidence,
          ])
        ).toEqual([
          [
            `Avazal:${conversationId}@${reply}`,
            `Avazal:${conversationId}@${ask}`,
            "answers",
            0.95,
          ],
        ]);
      })
  );
});
