import { Compose } from "@avazal/ai/services/compose/compose";
import { ForwardCompose } from "@avazal/ai/services/compose/forward-compose";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { CurrentMember } from "@avazal/schema/principal";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { notFound } from "../../http/api-errors";
import {
  composeSendersFailure,
  composeSendFailure,
  forwardFailure,
  senderMissing,
} from "./errors";

export const ComposeApiLive = HttpApiBuilder.group(
  AvazalApi,
  "compose",
  (handlers) =>
    Effect.gen(function* () {
      const compose = yield* Compose;
      const forwards = yield* ForwardCompose;

      return handlers
        .handle("list", () =>
          Effect.flatMap(CurrentMember, compose.list).pipe(
            Effect.withSpan("ComposeApi.list")
          )
        )
        .handle("create", ({ payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            compose.create(member, payload)
          ).pipe(
            Effect.catchTag("SenderMailboxMissing", senderMissing),
            Effect.withSpan("ComposeApi.create")
          )
        )
        .handle("get", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            compose.get(member, path.composeId)
          ).pipe(
            Effect.catchTag("ComposeNotFound", notFound),
            Effect.withSpan("ComposeApi.get"),
            Effect.annotateLogs({ composeId: path.composeId })
          )
        )
        .handle("save", ({ path, payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            compose.save(member, path.composeId, payload)
          ).pipe(
            Effect.catchTag("ComposeNotFound", notFound),
            Effect.withSpan("ComposeApi.save"),
            Effect.annotateLogs({ composeId: path.composeId })
          )
        )
        .handle("remove", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            compose.remove(member, path.composeId)
          ).pipe(
            Effect.catchTag("ComposeNotFound", notFound),
            Effect.withSpan("ComposeApi.remove"),
            Effect.annotateLogs({ composeId: path.composeId })
          )
        )
        .handle("senders", ({ urlParams }) =>
          Effect.flatMap(CurrentMember, (member) =>
            compose.senders(member, urlParams.accountId)
          ).pipe(
            Effect.catchAll(composeSendersFailure),
            Effect.withSpan("ComposeApi.senders")
          )
        )
        .handle("send", ({ path, payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            compose.send(member, path.composeId, payload)
          ).pipe(
            Effect.catchAll(composeSendFailure),
            Effect.withSpan("ComposeApi.send"),
            Effect.annotateLogs({ composeId: path.composeId })
          )
        )
        .handle("forward", ({ path, payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            forwards.forward(member, path.messageId, payload.timeZone ?? "UTC")
          ).pipe(
            Effect.catchAll(forwardFailure),
            Effect.withSpan("ComposeApi.forward"),
            Effect.annotateLogs({ messageId: path.messageId })
          )
        );
    })
);
