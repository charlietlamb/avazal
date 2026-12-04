import type { Trigger } from "@avazal/schema/ambient/triggers/trigger";
import type { GithubEvent } from "@avazal/triggers/schema/github-event";
import { Context, type Effect } from "effect";

export class EventFit extends Context.Tag("@avazal/ambient/EventFit")<
  EventFit,
  {
    readonly keep: (
      triggers: readonly Trigger[],
      event: GithubEvent
    ) => Effect.Effect<readonly Trigger[]>;
  }
>() {}
