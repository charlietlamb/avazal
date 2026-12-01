import {
  highest,
  type Level,
  LevelOrder,
  lowest,
} from "@avazal/schema/access/level";
import type { GuardedKind } from "@avazal/schema/access/object-ref";
import type { AgentScope } from "@avazal/schema/agents/agent-scopes";
import type { Principal } from "@avazal/schema/principal";
import { Array as Arr, Option } from "effect";

type ScopeLevels = Partial<Readonly<Record<AgentScope, Level>>>;

const MESSAGES: ScopeLevels = {
  "messages:read": "view",
  "messages:write": "reply",
  "messages:send": "reply",
};

const scopeLevels: { readonly [K in GuardedKind]: ScopeLevels } = {
  MailThread: MESSAGES,
  ChatConversation: MESSAGES,
  Contact: { "people:read": "view", "people:write": "manage" },
  CalendarEvent: { "events:read": "view", "events:write": "manage" },
};

const GUEST_CAP: Level = "reply";

export const scopeCap = (
  scopes: readonly AgentScope[],
  kind: GuardedKind
): Option.Option<Level> =>
  Option.map(
    Option.liftPredicate(
      Arr.filterMap(scopes, (scope) =>
        Option.fromNullable(scopeLevels[kind][scope])
      ),
      Arr.isNonEmptyArray
    ),
    Arr.max(LevelOrder)
  );

export const capFor = (
  principal: Principal,
  kind: GuardedKind
): Option.Option<Level> => {
  if (principal._tag === "Guest") {
    return Option.some(GUEST_CAP);
  }
  return principal.agent === undefined
    ? Option.some("manage")
    : scopeCap(principal.agent.scopes, kind);
};

export interface Found {
  readonly granted: Option.Option<Level>;
  readonly native: Option.Option<Level>;
}

export const resolveLevel = (
  found: Found,
  cap: Option.Option<Level>
): Option.Option<Level> =>
  Option.zipWith(
    Option.orElse(Option.zipWith(found.native, found.granted, highest), () =>
      Option.orElse(found.native, () => found.granted)
    ),
    cap,
    lowest
  );
