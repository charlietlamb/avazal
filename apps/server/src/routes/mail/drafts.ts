import { DraftTrigger } from "@avazal/ai/draft-trigger";
import { Drafts } from "@avazal/ai/drafts";
import { ReplySender } from "@avazal/ai/send-reply";
import { CurrentSession } from "@avazal/schema/mail";
import type {
  AiSettings,
  DraftEditRequest,
  DraftId,
  ReplyRequest,
} from "@avazal/schema/mail-ai";
import { Effect } from "effect";
import { unavailableFailure } from "../../http/provider-errors";
import { draftMissing, replyFailure } from "./draft-errors";

interface ThreadCall {
  readonly path: { readonly threadId: string };
}

interface DraftCall {
  readonly path: { readonly draftId: DraftId };
}

export const requestDraft = ({ path }: ThreadCall) =>
  Effect.gen(function* () {
    const session = yield* CurrentSession;
    const found = yield* (yield* DraftTrigger)
      .request(session, path.threadId)
      .pipe(Effect.catchTag("Transient", unavailableFailure));
    if (!found) {
      return yield* draftMissing();
    }
  }).pipe(
    Effect.withSpan("DraftsApi.request"),
    Effect.annotateLogs({ threadId: path.threadId })
  );

export const editDraft = ({
  path,
  payload,
}: DraftCall & { readonly payload: DraftEditRequest }) =>
  Effect.gen(function* () {
    yield* (yield* Drafts).edit(
      yield* CurrentSession,
      path.draftId,
      payload.body
    );
  }).pipe(
    Effect.catchTag("DraftNotFound", draftMissing),
    Effect.withSpan("DraftsApi.edit"),
    Effect.annotateLogs({ draftId: path.draftId })
  );

export const discardDraft = ({ path }: DraftCall) =>
  Effect.gen(function* () {
    yield* (yield* Drafts).discard(yield* CurrentSession, path.draftId);
  }).pipe(
    Effect.catchTag("DraftNotFound", draftMissing),
    Effect.withSpan("DraftsApi.discard"),
    Effect.annotateLogs({ draftId: path.draftId })
  );

export const keepDraft = ({ path }: DraftCall) =>
  Effect.gen(function* () {
    yield* (yield* Drafts).keep(yield* CurrentSession, path.draftId);
  }).pipe(
    Effect.catchTag("DraftNotFound", draftMissing),
    Effect.withSpan("DraftsApi.keep"),
    Effect.annotateLogs({ draftId: path.draftId })
  );

export const sendReply = ({
  path,
  payload,
}: ThreadCall & { readonly payload: ReplyRequest }) =>
  Effect.gen(function* () {
    return yield* (yield* ReplySender).reply(
      yield* CurrentSession,
      path.threadId,
      payload
    );
  }).pipe(
    Effect.catchAll(replyFailure),
    Effect.withSpan("DraftsApi.reply"),
    Effect.annotateLogs({ threadId: path.threadId })
  );

export const aiSettings = () =>
  Effect.gen(function* () {
    return yield* (yield* Drafts).settings(yield* CurrentSession);
  }).pipe(Effect.withSpan("DraftsApi.settings"));

export const updateAiSettings = ({
  payload,
}: {
  readonly payload: AiSettings;
}) =>
  Effect.gen(function* () {
    return yield* (yield* Drafts).updateSettings(
      yield* CurrentSession,
      payload
    );
  }).pipe(Effect.withSpan("DraftsApi.updateSettings"));
