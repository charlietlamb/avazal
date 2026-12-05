import { Context, Effect, Layer } from "effect";
import type { StoreUnavailable } from "../../schema/errors";
import type { LinkJob, Settled } from "./link-job";

export class LinkJobHandler extends Context.Tag(
  "@avazal/ledger/LinkJobHandler"
)<
  LinkJobHandler,
  {
    readonly handle: (
      job: LinkJob,
      leaseToken: string
    ) => Effect.Effect<Settled, StoreUnavailable>;
  }
>() {}

export const NoJudgeLive = Layer.succeed(
  LinkJobHandler,
  LinkJobHandler.of({
    handle: () =>
      Effect.succeed({ _tag: "skipped", reason: "no_judge" } as const),
  })
);
