import { randomBytes } from "node:crypto";
import {
  Clock,
  Context,
  Duration,
  Effect,
  HashMap,
  Layer,
  Option,
  Ref,
} from "effect";

export const ASKER_PREFIX = "avs_";
const LIFETIME = Duration.minutes(5);

export interface SlackAsker {
  readonly teamId: string;
  readonly userId: string;
}

interface Issued {
  readonly asker: SlackAsker;
  readonly expiresAt: number;
}

export class AgentAskers extends Context.Tag("@avazal/ledger/AgentAskers")<
  AgentAskers,
  {
    readonly issue: (asker: SlackAsker) => Effect.Effect<string>;
    readonly read: (token: string) => Effect.Effect<Option.Option<SlackAsker>>;
  }
>() {}

export const AgentAskersLive = Layer.effect(
  AgentAskers,
  Effect.gen(function* () {
    const issued = yield* Ref.make(HashMap.empty<string, Issued>());
    const unexpired = (entries: HashMap.HashMap<string, Issued>, now: number) =>
      HashMap.filter(entries, (entry) => entry.expiresAt > now);

    return AgentAskers.of({
      issue: (asker) =>
        Effect.gen(function* () {
          const now = yield* Clock.currentTimeMillis;
          const token = `${ASKER_PREFIX}${randomBytes(32).toString("base64url")}`;
          yield* Ref.update(issued, (entries) =>
            HashMap.set(unexpired(entries, now), token, {
              asker,
              expiresAt: now + Duration.toMillis(LIFETIME),
            })
          );
          return token;
        }).pipe(Effect.withSpan("AgentAskers.issue")),
      read: (token) =>
        Effect.gen(function* () {
          const now = yield* Clock.currentTimeMillis;
          return HashMap.get(yield* Ref.get(issued), token).pipe(
            Option.filter((entry) => entry.expiresAt > now),
            Option.map((entry) => entry.asker)
          );
        }).pipe(Effect.withSpan("AgentAskers.read")),
    });
  })
);
