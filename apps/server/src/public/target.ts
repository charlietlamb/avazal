import {
  type AgentScope,
  grants,
} from "@avazal/schema/agents/agent-scopes";
import { CurrentMember } from "@avazal/schema/principal";
import { ScopeRequired } from "@avazal/schema/public/agent-authentication";
import { InvalidId, Unsupported } from "@avazal/schema/public/errors";
import { parseTarget, type Target } from "@avazal/schema/public/ids";
import { Effect, Option } from "effect";

type Tag = Target["_tag"];
type Prefixed = Extract<Target, { _tag: "Prefixed" }>;

export const targetOf = (id: string) =>
  Option.match(parseTarget(id), {
    onNone: () =>
      Effect.fail(
        new InvalidId({ id, message: `${id} is not an id Avazal knows.` })
      ),
    onSome: Effect.succeed,
  });

export const unsupported = (message: string) =>
  Effect.fail(new Unsupported({ message }));

/* The target behind an id, when it is one of the kinds an operation takes; otherwise Unsupported naming what it takes. */
export const expectTarget = <const T extends Tag>(
  id: string,
  tags: readonly T[],
  takes: string
): Effect.Effect<Extract<Target, { _tag: T }>, InvalidId | Unsupported> =>
  Effect.flatMap(targetOf(id), (target) =>
    (tags as readonly Tag[]).includes(target._tag)
      ? Effect.succeed(target as Extract<Target, { _tag: T }>)
      : unsupported(`${id} isn't supported here. This takes ${takes}.`)
  );

export const expectPrefix = (
  id: string,
  prefixes: readonly string[],
  takes: string
): Effect.Effect<Prefixed, InvalidId | Unsupported> =>
  Effect.flatMap(expectTarget(id, ["Prefixed"], takes), (target) =>
    prefixes.includes(target.prefix)
      ? Effect.succeed(target)
      : unsupported(`${id} isn't supported here. This takes ${takes}.`)
  );

/* A key carries only the scopes it was given; a person signed in to the app has them all. */
export const requireScope = (scope: AgentScope) =>
  Effect.flatMap(CurrentMember, (member) =>
    member.agent === undefined || grants(member.agent.scopes, scope)
      ? Effect.void
      : Effect.fail(
          new ScopeRequired({
            scope,
            message: `This key is missing the ${scope} scope. Create a key with it in Settings → API keys.`,
          })
        )
  );
