import { Context, Effect, Layer, Option } from "effect";
import type { StoreUnavailable } from "../../../schema/errors";
import { SlackApi, SlackApiError, type SlackFailure } from "../api/slack-api";
import { conversationsInfo, isSharedChannel } from "../api/slack-methods";
import { SlackInstalls } from "../store/slack-installs";

export type ChannelVerdict = "public" | "shared" | "private";

const HIDDEN = new Set(["channel_not_found", "missing_scope"]);

const isHidden = (failure: SlackFailure) =>
  failure._tag === "SlackApiError" && HIDDEN.has(failure.code);

export class ChannelCheck extends Context.Tag("@avazal/ledger/ChannelCheck")<
  ChannelCheck,
  {
    readonly verdict: (
      orgId: string,
      sourceId: string,
      channelId: string
    ) => Effect.Effect<ChannelVerdict, SlackFailure | StoreUnavailable>;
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
            return yield* new SlackApiError({
              method: "conversations.info",
              code: "not_authed",
            });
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
              return isSharedChannel(info) ? "shared" : "public";
            }),
            Effect.catchIf(isHidden, () =>
              Effect.succeed<ChannelVerdict>("private")
            )
          );
        }).pipe(
          Effect.annotateLogs({ sourceId, channelId }),
          Effect.withSpan("ChannelCheck.verdict")
        ),
    });
  })
);
