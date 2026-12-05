import { Context, Effect, Layer, Option } from "effect";
import type { StoreUnavailable } from "../../../schema/errors";
import { SlackApi } from "../api/slack-api";
import { conversationsInfo } from "../api/slack-methods";
import { SlackInstalls } from "../store/slack-installs";

export type ChannelVerdict = "public" | "shared" | "private";

export class ChannelCheck extends Context.Tag("@avazal/ledger/ChannelCheck")<
  ChannelCheck,
  {
    readonly verdict: (
      orgId: string,
      sourceId: string,
      channelId: string
    ) => Effect.Effect<ChannelVerdict, StoreUnavailable>;
  }
>() {}

export const ChannelCheckLive = Layer.effect(
  ChannelCheck,
  Effect.gen(function* () {
    const installs = yield* SlackInstalls;
    const api = yield* SlackApi;
    return ChannelCheck.of({
      verdict: (orgId, sourceId, channelId) =>
        Effect.gen(function* () {
          const token = yield* installs.token(orgId, sourceId);
          if (Option.isNone(token)) {
            return "private" as const;
          }
          return yield* conversationsInfo(
            sourceId,
            token.value,
            channelId
          ).pipe(
            Effect.provideService(SlackApi, api),
            Effect.map((info): ChannelVerdict => {
              if (info.is_private) {
                return "private";
              }
              return info.is_shared || info.is_ext_shared || info.is_org_shared
                ? "shared"
                : "public";
            }),
            Effect.catchAll(() => Effect.succeed<ChannelVerdict>("private"))
          );
        }).pipe(
          Effect.annotateLogs({ sourceId, channelId }),
          Effect.withSpan("ChannelCheck.verdict")
        ),
    });
  })
);
