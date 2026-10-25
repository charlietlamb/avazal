import { Compose } from "@avazal/ai/compose";
import { ForwardCompose } from "@avazal/ai/forward-compose";
import type { ForwardRequest } from "@avazal/schema/mail";
import type {
  ComposeCreate,
  ComposeDraftId,
  ComposeFields,
} from "@avazal/schema/mail-ai";
import type { SendOptions } from "@avazal/schema/outbox";
import { CurrentSession } from "@avazal/schema/principal";
import { Effect } from "effect";
import {
  composeMissing,
  composeSendersFailure,
  composeSendFailure,
  forwardFailure,
  senderMissing,
} from "./compose-errors";

interface ComposeCall {
  readonly path: { readonly composeId: ComposeDraftId };
}

export const listCompose = () =>
  Effect.gen(function* () {
    return yield* (yield* Compose).list(yield* CurrentSession);
  }).pipe(Effect.withSpan("ComposeApi.list"));

export const createCompose = ({
  payload,
}: {
  readonly payload: ComposeCreate;
}) =>
  Effect.gen(function* () {
    return yield* (yield* Compose).create(yield* CurrentSession, payload);
  }).pipe(
    Effect.catchTag("SenderMailboxMissing", senderMissing),
    Effect.withSpan("ComposeApi.create")
  );

export const forwardMessage = ({
  path,
  payload,
}: {
  readonly path: { readonly messageId: string };
  readonly payload: ForwardRequest;
}) =>
  Effect.gen(function* () {
    return yield* (yield* ForwardCompose).forward(
      yield* CurrentSession,
      path.messageId,
      payload.timeZone ?? "UTC"
    );
  }).pipe(
    Effect.catchAll(forwardFailure),
    Effect.withSpan("ComposeApi.forward"),
    Effect.annotateLogs({ messageId: path.messageId })
  );

export const getCompose = ({ path }: ComposeCall) =>
  Effect.gen(function* () {
    return yield* (yield* Compose).get(yield* CurrentSession, path.composeId);
  }).pipe(
    Effect.catchTag("ComposeNotFound", composeMissing),
    Effect.withSpan("ComposeApi.get"),
    Effect.annotateLogs({ composeId: path.composeId })
  );

export const saveCompose = ({
  path,
  payload,
}: ComposeCall & { readonly payload: ComposeFields }) =>
  Effect.gen(function* () {
    return yield* (yield* Compose).save(
      yield* CurrentSession,
      path.composeId,
      payload
    );
  }).pipe(
    Effect.catchTag("ComposeNotFound", composeMissing),
    Effect.withSpan("ComposeApi.save"),
    Effect.annotateLogs({ composeId: path.composeId })
  );

export const removeCompose = ({ path }: ComposeCall) =>
  Effect.gen(function* () {
    yield* (yield* Compose).remove(yield* CurrentSession, path.composeId);
  }).pipe(
    Effect.catchTag("ComposeNotFound", composeMissing),
    Effect.withSpan("ComposeApi.remove"),
    Effect.annotateLogs({ composeId: path.composeId })
  );

export const sendCompose = ({
  path,
  payload,
}: ComposeCall & { readonly payload: SendOptions }) =>
  Effect.gen(function* () {
    return yield* (yield* Compose).send(
      yield* CurrentSession,
      path.composeId,
      payload
    );
  }).pipe(
    Effect.catchAll(composeSendFailure),
    Effect.withSpan("ComposeApi.send"),
    Effect.annotateLogs({ composeId: path.composeId })
  );

export const sendersCompose = ({
  urlParams,
}: {
  readonly urlParams: { readonly accountId?: string | undefined };
}) =>
  Effect.gen(function* () {
    return yield* (yield* Compose).senders(
      yield* CurrentSession,
      urlParams.accountId
    );
  }).pipe(
    Effect.catchAll(composeSendersFailure),
    Effect.withSpan("ComposeApi.senders")
  );
