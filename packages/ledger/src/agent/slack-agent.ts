import { Context, type Effect } from "effect";
import type { RawDelivery } from "../intake/schemes/scheme";
import type { AgentAsk } from "../sources/slack/door/agent-asks";
import type { InstallRoute } from "../sources/slack/store/install-repository";

export class SlackAgent extends Context.Tag("@avazal/ledger/SlackAgent")<
  SlackAgent,
  {
    readonly ask: (
      delivery: RawDelivery,
      route: InstallRoute,
      ask: AgentAsk
    ) => Effect.Effect<void>;
  }
>() {}
