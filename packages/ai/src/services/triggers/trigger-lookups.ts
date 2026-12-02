import type { Member } from "@avazal/schema/principal";
import { Context, type Effect } from "effect";
import type {
  NamedChannel,
  NamedList,
  NamedSender,
} from "../../domain/triggers/directory";

export interface SenderQuery {
  readonly ids: readonly string[];
  readonly words: readonly string[];
}

export class TriggerLookups extends Context.Tag("@avazal/ai/TriggerLookups")<
  TriggerLookups,
  {
    readonly channels: (
      member: Member
    ) => Effect.Effect<readonly NamedChannel[]>;
    readonly lists: (member: Member) => Effect.Effect<readonly NamedList[]>;
    readonly me: (member: Member) => Effect.Effect<readonly string[]>;
    readonly senders: (
      member: Member,
      query: SenderQuery
    ) => Effect.Effect<readonly NamedSender[]>;
  }
>() {}
