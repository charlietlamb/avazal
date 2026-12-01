import type { UpdateMessage } from "@avazal/schema/public/messages";
import { Effect } from "effect";
import { delegate, delegateWith } from "../delegate";
import { expectPrefix, unsupported } from "../target";
import {
  asCompose,
  asDraft,
  asOutbox,
  attachments,
  bodyOf,
  recipientsOr,
  TAKES,
} from "./mail-input";
import { whenOk } from "./reply";
import { composeDraft, replyDraftStub, scheduledSend } from "./shape-mail";
import type { MessageProvider } from "./types";

type Changes = Omit<typeof UpdateMessage.Type, "id">;

const CHAT_ONLY = ["pinned", "read", "saved", "done"] as const;

const rescheduled = (id: string, sendAt: Date | undefined) =>
  sendAt === undefined
    ? unsupported("A scheduled email takes sendAt.")
    : delegateWith(
        (api) =>
          api.outbox.reschedule({
            path: { outboxId: asOutbox(id) },
            payload: { sendAt },
          }),
        scheduledSend
      );

const editedReply = (id: string, changes: Changes) =>
  Effect.gen(function* () {
    if (changes.stale === false) {
      return yield* delegateWith(
        (api) => api.drafts.keep({ path: { draftId: asDraft(id) } }),
        () => replyDraftStub(id, "")
      );
    }
    const body = bodyOf(changes);
    if (body === undefined) {
      return yield* unsupported(
        "A reply draft takes body, with recipients and attachments if they change."
      );
    }
    const files = yield* attachments(changes.attachments ?? []);
    const to = changes.recipients?.to;
    return yield* delegateWith(
      (api) =>
        api.drafts.edit({
          path: { draftId: asDraft(id) },
          payload: {
            body,
            attachments: changes.attachments === undefined ? undefined : files,
            recipients:
              to === undefined
                ? undefined
                : { to, cc: changes.recipients?.cc ?? [] },
          },
        }),
      () => replyDraftStub(id, body)
    );
  });

const editedCompose = (id: string, changes: Changes) =>
  whenOk(
    delegate((api) => api.compose.get({ path: { composeId: asCompose(id) } })),
    (current) =>
      Effect.gen(function* () {
        const { recipients } = changes;
        const to = yield* recipientsOr(recipients?.to, current.to);
        const cc = yield* recipientsOr(recipients?.cc, current.cc);
        const bcc = yield* recipientsOr(recipients?.bcc, current.bcc);
        const files =
          changes.attachments === undefined
            ? current.attachments
            : yield* attachments(changes.attachments);
        return yield* delegateWith(
          (api) =>
            api.compose.save({
              path: { composeId: current.id },
              payload: {
                from: current.from,
                to,
                cc,
                bcc,
                subject: changes.subject ?? current.subject,
                body: bodyOf(changes) ?? current.body,
                attachments: files,
              },
            }),
          composeDraft
        );
      })
  );

export const updateMail: MessageProvider["update"] = ({ id, ...changes }) =>
  Effect.gen(function* () {
    const found = yield* expectPrefix(id, ["mdrf", "mcmp", "mout"], TAKES);
    if (CHAT_ONLY.some((field) => changes[field] !== undefined)) {
      return yield* unsupported(
        "Pinned, read, saved and done apply to chat. Email read state is conversations_update."
      );
    }
    switch (found.prefix) {
      case "mout":
        return yield* rescheduled(id, changes.sendAt);
      case "mdrf":
        return yield* editedReply(id, changes);
      default:
        return yield* editedCompose(id, changes);
    }
  });
