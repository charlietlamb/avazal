import { Compose } from "@avazal/ai/compose";
import {
  CurrentSession,
  InvalidRecipients,
  NoMailbox,
} from "@avazal/schema/mail";
import type {
  ComposeCreate,
  ComposeDraftId,
  ComposeFields,
} from "@avazal/schema/mail-ai";
import { HttpApiError } from "@effect/platform";
import { Effect } from "effect";

const notFound = () => new HttpApiError.NotFound();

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
    Effect.catchTag("SenderMailboxMissing", () => new NoMailbox()),
    Effect.withSpan("ComposeApi.create")
  );

export const getCompose = ({ path }: ComposeCall) =>
  Effect.gen(function* () {
    return yield* (yield* Compose).get(yield* CurrentSession, path.composeId);
  }).pipe(
    Effect.catchTag("ComposeNotFound", notFound),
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
    Effect.catchTag("ComposeNotFound", notFound),
    Effect.withSpan("ComposeApi.save"),
    Effect.annotateLogs({ composeId: path.composeId })
  );

export const removeCompose = ({ path }: ComposeCall) =>
  Effect.gen(function* () {
    yield* (yield* Compose).remove(yield* CurrentSession, path.composeId);
  }).pipe(
    Effect.catchTag("ComposeNotFound", notFound),
    Effect.withSpan("ComposeApi.remove"),
    Effect.annotateLogs({ composeId: path.composeId })
  );

export const sendCompose = ({ path }: ComposeCall) =>
  Effect.gen(function* () {
    yield* (yield* Compose).send(yield* CurrentSession, path.composeId);
  }).pipe(
    Effect.catchTags({
      ComposeNotFound: notFound,
      ComposeSending: () => new HttpApiError.Conflict(),
      RecipientsMissing: () => new InvalidRecipients({ invalid: [] }),
      SenderMailboxMissing: () => new NoMailbox(),
      RateLimited: Effect.die,
      AuthRevoked: Effect.die,
      ProviderUnavailable: Effect.die,
      Transient: Effect.die,
    }),
    Effect.withSpan("ComposeApi.send"),
    Effect.annotateLogs({ composeId: path.composeId })
  );
