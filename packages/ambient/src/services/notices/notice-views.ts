import { harnessOf, type RunRow } from "@avazal/agents/repositories/run-rows";
import { RunStore } from "@avazal/agents/repositories/run-store";
import type {
  SentNotice,
  SentNoticeKind,
} from "@avazal/chat/ports/sent-notices";
import { ownedBy } from "@avazal/chat/repositories/db/viewer";
import { Database } from "@avazal/db/client";
import { chatAccount, chatMembership } from "@avazal/db/schema";
import type { Envelope } from "@avazal/schema/agents/runs/events";
import { foldAll } from "@avazal/schema/agents/runs/fold";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import {
  emptyTranscript,
  type Transcript,
} from "@avazal/schema/agents/runs/transcript";
import {
  NOTICE_TITLE,
  type NoticeTemplate,
  type Notify,
  type RunNoticeOutcome,
} from "@avazal/schema/ambient/effects";
import { PAUSE_LABEL } from "@avazal/schema/ambient/triggers/pause-notice";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { ConversationId } from "@avazal/schema/chat/ids";
import { noticePath } from "@avazal/schema/chat/notices/notice";
import type { Session } from "@avazal/schema/principal";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { Array as Arr, Context, Effect, Layer, Option, Schema } from "effect";
import {
  reportText,
  runNoticePath,
  runNoticeText,
} from "../../domain/assistant/run-notice";
import { messageOf } from "../../domain/links/message-object";
import type { StoredReceipt } from "../../repositories/receipt-store";
import { TriggerStore } from "../../repositories/trigger-store";

export const NOTICE_KIND: Readonly<Record<NoticeTemplate, SentNoticeKind>> = {
  needs_you: "agent",
  fyi: "agent",
  done: "agent",
  urgent: "urgent",
  draft_ready: "agent",
  agent_report: "agent",
  welcome: "agent",
  trigger_paused: "agent",
  trigger_turn_on: "agent",
};

const MESSAGE_BODY = "From Avazal";

export const WELCOME = {
  title: "Welcome to Avazal",
  body: "I'll message you here when something needs you.",
  path: "/",
};

export interface NoticeView extends SentNotice {
  readonly template: NoticeTemplate;
}

export interface NoticeViewsShape {
  readonly views: (
    session: Session,
    receipts: readonly StoredReceipt[]
  ) => Effect.Effect<readonly NoticeView[]>;
}

export class NoticeViews extends Context.Tag("@avazal/ambient/NoticeViews")<
  NoticeViews,
  NoticeViewsShape
>() {}

interface RunWithEvents {
  readonly events: readonly Envelope[];
  readonly row: RunRow;
}

interface Sent {
  readonly effect: Notify;
  readonly receipt: StoredReceipt;
}

const decodeConversationId = Schema.decodeUnknownOption(ConversationId);
const decodeRunId = Schema.decodeUnknownOption(AgentRunId);

const notifyOf = (receipt: StoredReceipt): Sent[] =>
  receipt.effect._tag === "Notify" ? [{ receipt, effect: receipt.effect }] : [];

const conversationOf = ({ effect }: Sent) => {
  const message = messageOf(effect.subject);
  if (message !== null) {
    return message.source === "chat"
      ? decodeConversationId(message.conversationId)
      : Option.none();
  }
  return effect.subject._tag === "Avazal"
    ? decodeConversationId(effect.subject.id)
    : Option.none();
};

const runOf = ({ effect }: Sent) =>
  effect.subject._tag === "Avazal" && effect.subject.message === null
    ? decodeRunId(effect.subject.id)
    : Option.none();

const pauseOf = ({ effect }: Sent) =>
  effect.template === "trigger_paused" &&
  effect.triggerId !== undefined &&
  effect.pauseReason !== undefined
    ? Option.some({ triggerId: effect.triggerId, reason: effect.pauseReason })
    : Option.none();

const hasReport = (transcript: Transcript | null) =>
  transcript?.parts.some(
    (part) => part._tag === "Report" && part.summary.trim() !== ""
  ) ?? false;

export const silentTriggerRun = (
  row: RunRow,
  outcome: RunNoticeOutcome,
  transcript: Transcript | null
) => row.triggerId !== null && outcome === "finished" && !hasReport(transcript);

interface Loaded {
  readonly runs: ReadonlyMap<string, RunWithEvents>;
  readonly triggerNames: ReadonlyMap<string, string>;
  readonly workspaces: ReadonlyMap<string, string>;
}

type Shown = Pick<NoticeView, "title" | "body" | "path" | "place">;

const welcomeShown = ({ effect }: Sent): Option.Option<Shown> =>
  effect.template === "welcome"
    ? Option.some({ ...WELCOME, place: null })
    : Option.none();

const pauseShown = (item: Sent, loaded: Loaded): Option.Option<Shown> =>
  Option.flatMap(pauseOf(item), ({ triggerId, reason }) =>
    Option.map(
      Option.fromNullable(loaded.triggerNames.get(triggerId)),
      (name) => ({
        title: `${name} paused`,
        body: PAUSE_LABEL[reason],
        path: `/settings/triggers?trigger=${triggerId}`,
        place: null,
      })
    )
  );

const runShown = (item: Sent, loaded: Loaded): Option.Option<Shown> =>
  Option.flatMap(runOf(item), (runId) => {
    const found = loaded.runs.get(runId);
    const { outcome } = item.effect;
    if (found === undefined || outcome === undefined) {
      return Option.none();
    }
    const transcript = Arr.isEmptyReadonlyArray(found.events)
      ? null
      : foldAll(emptyTranscript, found.events);
    if (silentTriggerRun(found.row, outcome, transcript)) {
      return Option.none();
    }
    const text = runNoticeText(
      { harness: harnessOf(found.row), title: found.row.title },
      outcome,
      transcript
    );
    const routed =
      item.effect.triggerId === undefined ? null : reportText(transcript);
    return Option.some({
      ...text,
      body: routed ?? text.body,
      path: runNoticePath(runId),
      place: null,
    });
  });

const messageShown = (item: Sent, loaded: Loaded): Option.Option<Shown> =>
  Option.flatMap(conversationOf(item), (conversationId) =>
    Option.map(
      Option.fromNullable(loaded.workspaces.get(conversationId)),
      (workspaceId) => {
        const place = { conversationId, threadRootId: null };
        return {
          title: NOTICE_TITLE[item.effect.template],
          body: MESSAGE_BODY,
          place,
          path: noticePath({ workspaceId, ...place }),
        };
      }
    )
  );

const viewOf =
  (loaded: Loaded) =>
  (item: Sent): Option.Option<NoticeView> =>
    Option.map(
      Option.firstSomeOf([
        welcomeShown(item),
        pauseShown(item, loaded),
        runShown(item, loaded),
        messageShown(item, loaded),
      ]),
      (shown) => ({
        id: item.receipt.id,
        reason: NOTICE_KIND[item.effect.template],
        template: item.effect.template,
        at: item.receipt.at,
        ...shown,
      })
    );

export const NoticeViewsLive = Layer.effect(
  NoticeViews,
  Effect.gen(function* () {
    const db = yield* Database;
    const runs = yield* RunStore;
    const triggers = yield* TriggerStore;

    const workspacesOf = (session: Session, ids: readonly ConversationId[]) =>
      Arr.isEmptyReadonlyArray(ids)
        ? Effect.succeed(new Map<string, string>())
        : Effect.map(
            Effect.promise(() =>
              db
                .select({
                  id: chatMembership.conversationId,
                  workspaceId: chatAccount.workspaceId,
                })
                .from(chatMembership)
                .innerJoin(
                  chatAccount,
                  eq(chatAccount.id, chatMembership.accountId)
                )
                .where(
                  and(
                    inArray(chatMembership.conversationId, [...ids]),
                    isNull(chatMembership.leftAt),
                    ownedBy(session)
                  )
                )
            ),
            (rows) => new Map(rows.map((row) => [row.id, row.workspaceId]))
          );

    const runsOf = (session: Session, ids: readonly AgentRunId[]) =>
      Effect.map(
        Effect.all([
          runs.rowsOf(session.organizationId, ids),
          runs.eventsOf(session.organizationId, ids),
        ]),
        ([rows, events]) =>
          new Map(
            rows.map((row): [string, RunWithEvents] => [
              row.id,
              { row, events: events.get(row.id) ?? [] },
            ])
          )
      );

    const triggerNamesOf = (session: Session, ids: readonly TriggerId[]) =>
      Effect.map(
        Effect.forEach(
          ids,
          (id) =>
            Effect.map(
              triggers.get(session.organizationId, id),
              Option.map((trigger): [string, string] => [id, trigger.name])
            ),
          { concurrency: "unbounded" }
        ),
        (found) => new Map(Arr.getSomes(found))
      );

    const views = (session: Session, receipts: readonly StoredReceipt[]) =>
      Effect.gen(function* () {
        const sent = receipts.flatMap(notifyOf);
        const [workspaces, runRows, triggerNames] = yield* Effect.all([
          workspacesOf(
            session,
            Arr.dedupe(Arr.getSomes(sent.map(conversationOf)))
          ),
          runsOf(session, Arr.dedupe(Arr.getSomes(sent.map(runOf)))),
          triggerNamesOf(
            session,
            Arr.dedupe(
              Arr.getSomes(sent.map(pauseOf)).map(({ triggerId }) => triggerId)
            )
          ),
        ]);

        return Arr.getSomes(
          sent.map(viewOf({ workspaces, runs: runRows, triggerNames }))
        );
      }).pipe(Effect.withSpan("NoticeViews.views"));

    return NoticeViews.of({ views });
  })
);
