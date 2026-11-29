import { messageKey } from "@avazal/chat/domain/messages/message-key";
import type { MessageAmbient } from "@avazal/schema/ambient/api";
import type { MessageRef } from "@avazal/schema/ambient/classification";
import { DEFAULT_AMBIENT_POLICY } from "@avazal/schema/ambient/policy";
import type { Member } from "@avazal/schema/principal";
import { refKey } from "@avazal/schema/refs/object-ref";
import { Clock, Config, Context, Duration, Effect, Layer } from "effect";
import { messageObject } from "../domain/links/message-object";
import { type Judged, judge } from "../domain/priority/resolve";
import { LabelStore, type StoredLabel } from "../repositories/label-store";
import { ReceiptStore } from "../repositories/receipt-store";
import { VerdictFacts } from "../repositories/verdict-facts";
import { BrainLinks } from "./brain-links";

export interface AmbientStateShape {
  readonly messages: (
    viewer: Member,
    refs: readonly MessageRef[],
    view: AmbientView
  ) => Effect.Effect<readonly MessageAmbient[]>;
}

export class AmbientState extends Context.Tag("@avazal/ambient/AmbientState")<
  AmbientState,
  AmbientStateShape
>() {}

export type AmbientView = "shadow" | "live";

const Gates = Config.all({
  urgent: Config.boolean("AMBIENT_URGENT_LIVE").pipe(Config.withDefault(false)),
  modelLinks: Config.boolean("AMBIENT_MODEL_LINKS_LIVE").pipe(
    Config.withDefault(false)
  ),
});
const BUDGET_WINDOW = Duration.hours(24);

const keyOf = (ref: MessageRef) => messageKey(ref.conversationId, ref.id);

export const AmbientStateLive = Layer.effect(
  AmbientState,
  Effect.gen(function* () {
    const labels = yield* LabelStore;
    const facts = yield* VerdictFacts;
    const receipts = yield* ReceiptStore;
    const links = yield* BrainLinks;
    const gates = yield* Gates;

    const judged = (
      viewer: Member,
      found: readonly StoredLabel[],
      relation: (key: string) => Pick<Judged["facts"], "owner" | "duplicate">
    ) =>
      Effect.map(
        facts.chat(
          viewer,
          found.map(({ message }) => message)
        ),
        (known) =>
          found.flatMap((label): Judged[] => {
            const key = keyOf(label.message);
            const fact = known.get(key);
            return fact === undefined
              ? []
              : [
                  {
                    key,
                    label,
                    at: fact.at,
                    sender: fact.sender,
                    facts: { ...fact.facts, ...relation(key) },
                  },
                ];
          })
      );

    const earlierIncidents = (viewer: Member, current: readonly Judged[]) =>
      Effect.gen(function* () {
        const senders = [
          ...new Set(
            current
              .filter(
                ({ label }) =>
                  (label.incidentP ?? 0) >=
                  DEFAULT_AMBIENT_POLICY.thresholds.incident
              )
              .map(({ sender }) => sender)
          ),
        ];
        const since = new Date(
          (yield* Clock.currentTimeMillis) - Duration.toMillis(BUDGET_WINDOW)
        );
        const requested = new Set(current.map(({ key }) => key));
        const history = (yield* facts.incidentsFrom(
          viewer.organizationId,
          senders,
          since
        )).filter((ref) => !requested.has(keyOf(ref)));
        return yield* judged(
          viewer,
          yield* labels.of(viewer.organizationId, history),
          () => ({ owner: false, duplicate: false })
        );
      });

    const messages = (
      viewer: Member,
      refs: readonly MessageRef[],
      view: AmbientView
    ) =>
      Effect.gen(function* () {
        const objects = refs.map((ref) => messageObject(ref));
        const live = view === "live";
        const [found, linked, done] = yield* Effect.all(
          [
            labels.of(viewer.organizationId, refs),
            links.related(viewer, objects),
            receipts.forSubjects(viewer.organizationId, objects.map(refKey)),
          ],
          { concurrency: "unbounded" }
        );
        const related = (ref: MessageRef) =>
          (linked.get(refKey(messageObject(ref))) ?? []).filter(
            ({ basis }) => !live || gates.modelLinks || basis !== "model"
          );
        const mine = (ref: MessageRef) =>
          (done.get(refKey(messageObject(ref))) ?? []).filter(
            (receipt) =>
              receipt.actorId === viewer.userId ||
              receipt.recipientId === viewer.userId
          );
        const byKey = new Map(refs.map((ref) => [keyOf(ref), ref]));
        const relation = (key: string) => {
          const ref = byKey.get(key);
          return ref === undefined
            ? { owner: false, duplicate: false }
            : {
                owner: mine(ref).some(
                  ({ effect, undoneAt }) =>
                    effect._tag === "CreateTask" && undoneAt === undefined
                ),
                duplicate: related(ref).some(
                  ({ kind }) => kind === "duplicate"
                ),
              };
        };
        const current = yield* judged(
          viewer,
          found.filter(({ message }) => message.source === "chat"),
          relation
        );
        const verdicts = judge(
          [...current, ...(yield* earlierIncidents(viewer, current))],
          !live || gates.urgent
        );
        return refs.map(
          (message): MessageAmbient => ({
            message,
            verdict: verdicts.get(keyOf(message)) ?? null,
            links: related(message),
            effects: mine(message),
          })
        );
      }).pipe(
        Effect.withSpan("AmbientState.messages"),
        Effect.annotateLogs({ messages: refs.length })
      );

    return AmbientState.of({ messages });
  })
);
