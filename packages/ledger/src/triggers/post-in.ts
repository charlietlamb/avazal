import { JevMeter, type JevMeterShape } from "@avazal/jev/jev-meter";
import { Context, Effect, Layer, Option } from "effect";
import { composeMessage } from "../agent/agent-message";
import { AgentTurn } from "../agent/agent-turn";
import { LedgerDatabase } from "../db/ledger-database";
import type { TriggerId } from "../schema/ids";
import type {
  LedgerTrigger,
  LedgerTriggerDraft,
  TriggerChannel,
} from "../schema/trigger";
import type { LedgerDb } from "../store/ledger-db";
import { Viewer } from "../store/viewer";
import { mentionedChannels, postTargets } from "./destinations";
import { SlackSender } from "./slack-sender";
import { savePostIn } from "./store/trigger-repository";

export const TRIGGER_SAVED = "trigger_saved";

export interface PostInDeps {
  readonly agent: typeof AgentTurn.Service;
  readonly db: LedgerDb;
  readonly meter: JevMeterShape;
  readonly sender: typeof SlackSender.Service;
}

interface Saved {
  readonly draft: LedgerTriggerDraft;
  readonly id: TriggerId;
  readonly orgId: string;
  readonly ownerId: string;
}

const NOWHERE: readonly TriggerChannel[] = [];

const decidePostIn = (
  { agent, meter, sender }: PostInDeps,
  { draft, id, orgId, ownerId }: Saved
) =>
  draft.routes[0]._tag !== "Me" ||
  draft.when.sources[0]._tag === "GmailReceived"
    ? Effect.succeedSome(NOWHERE)
    : Effect.flatMap(
        composeMessage(agent, meter, {
          address: `${id}:${TRIGGER_SAVED}`,
          orgId,
          instruction: draft.prompt,
          event: {
            event: TRIGGER_SAVED,
            to: "owner",
            channels: mentionedChannels(draft),
          },
          links: [],
        }),
        (composed) => {
          if (composed._tag === "Unwritten") {
            return Effect.succeedNone;
          }
          if (composed._tag !== "PostIn") {
            return Effect.succeedSome(NOWHERE);
          }
          return sender.channels({ orgId, ownerId }).pipe(
            Effect.orElseSucceed(() => NOWHERE),
            Effect.map((workspace) =>
              Option.some(postTargets(draft, workspace, composed.channels))
            )
          );
        }
      );

export class TriggerPostIn extends Context.Tag("@avazal/ledger/TriggerPostIn")<
  TriggerPostIn,
  {
    readonly saved: (
      trigger: LedgerTrigger
    ) => Effect.Effect<LedgerTrigger, never, Viewer>;
  }
>() {}

export const TriggerPostInLive = Layer.effect(
  TriggerPostIn,
  Effect.gen(function* () {
    const deps = {
      agent: yield* AgentTurn,
      db: yield* LedgerDatabase,
      meter: yield* JevMeter,
      sender: yield* SlackSender,
    };
    return {
      saved: (trigger) =>
        Effect.flatMap(Viewer, ({ orgId }) =>
          Effect.map(
            resolvePostIn(deps, {
              draft: trigger,
              id: trigger.id,
              orgId,
              ownerId: trigger.ownerId,
            }),
            (postIn) => ({ ...trigger, postIn })
          )
        ),
    };
  })
);

export const resolvePostIn = (deps: PostInDeps, saved: Saved) =>
  decidePostIn(deps, saved).pipe(
    Effect.tap(
      Option.match({
        onNone: () => Effect.void,
        onSome: (decided) =>
          Effect.ignore(savePostIn(deps.db, saved.orgId, saved.id, decided)),
      })
    ),
    Effect.map(Option.getOrElse(() => NOWHERE)),
    Effect.annotateLogs({ triggerId: saved.id }),
    Effect.withSpan("Trigger.resolvePostIn")
  );
