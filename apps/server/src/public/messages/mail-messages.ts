import type { ComposeCreate, ThreadDetail } from "@avazal/schema/mail/ai";
import type { CreateMessage } from "@avazal/schema/public/messages";
import { HttpServerResponse } from "@effect/platform";
import { Effect } from "effect";
import { delegate, delegateWith } from "../delegate";
import { openPage, paginateFrom, timeOf } from "../page";
import { expectPrefix, expectTarget, unsupported } from "../target";
import {
  address,
  addresses,
  asCompose,
  asDraft,
  asOutbox,
  attachments,
  bodyOf,
  TAKES,
} from "./mail-input";
import { updateMail } from "./mail-update";
import { whenOk } from "./reply";
import {
  acceptedSend,
  composeDraft,
  draftBody,
  replyDraft,
  replyDraftStub,
  scheduledSend,
  threadMessage,
} from "./shape-mail";
import type { MessageProvider } from "./types";

const threadOf = (threadId: string) =>
  delegate((api) => api.inbox.thread({ path: { threadId } }));

const sendReply = (
  detail: ThreadDetail,
  options: {
    readonly body?: string;
    readonly gapValues?: Readonly<Record<string, string>>;
    readonly recipients?: {
      readonly to: readonly string[];
      readonly cc: readonly string[];
    };
    readonly sendAt?: Date;
  }
) => {
  const draft = detail.draft;
  if (draft === null) {
    return unsupported(
      "This thread has no reply draft. Call messages_create with the conversation and no body to have Avazal write one."
    );
  }
  const message = replyDraft(detail.thread, draft);
  const to = options.recipients?.to ?? draft.recipients.to;
  return delegateWith(
    (api) =>
      api.drafts.reply({
        path: { threadId: detail.thread.id },
        payload: {
          draftId: draft.id,
          body: options.body ?? draftBody(draft),
          recipients: {
            to: to as [string, ...string[]],
            cc: options.recipients?.cc ?? draft.recipients.cc,
          },
          gapValues: options.gapValues ?? {},
          sendAt: options.sendAt,
        },
      }),
    (accepted) =>
      acceptedSend(accepted, {
        ...message,
        markdown: options.body ?? message.markdown,
      })
  );
};

const composeFields = (fields: ComposeFields) => fields;

const writeEmail = (
  payload: typeof CreateMessage.Type,
  prefill: ComposeCreate | null
) =>
  Effect.gen(function* () {
    const to = yield* addresses(payload.to ?? []);
    const cc = yield* addresses(payload.cc ?? []);
    const bcc = yield* addresses(payload.bcc ?? []);
    const files = yield* attachments(payload.attachments ?? []);
    const from =
      payload.from === undefined ? null : yield* address(payload.from);
    const note = bodyOf(payload);
    const created: ComposeCreate = {
      accountId: payload.account ?? prefill?.accountId,
      from: from ?? prefill?.from ?? null,
      to: to.length > 0 ? to : (prefill?.to ?? []),
      cc: cc.length > 0 ? cc : (prefill?.cc ?? []),
      bcc: bcc.length > 0 ? bcc : (prefill?.bcc ?? []),
      subject: payload.subject ?? prefill?.subject ?? "",
      body: [note, prefill?.body].filter(Boolean).join("\n\n"),
      attachments: files.length > 0 ? files : (prefill?.attachments ?? []),
    };
    return yield* whenOk(
      delegate((api) => api.compose.create({ payload: created })),
      (draft) =>
        payload.draft === true
          ? Effect.succeed(composeDraft(draft))
          : delegateWith(
              (api) =>
                api.compose.send({
                  path: { composeId: draft.id },
                  payload: { sendAt: payload.sendAt },
                }),
              (accepted) => acceptedSend(accepted, composeDraft(draft))
            )
    );
  });

const requestsReplyDraft = (payload: typeof CreateMessage.Type) =>
  payload.conversation?.startsWith("mthr_") === true &&
  bodyOf(payload) === undefined;

export const mailMessages: MessageProvider = {
  sends: (payload) => payload.draft !== true && !requestsReplyDraft(payload),

  list: (query) =>
    Effect.gen(function* () {
      if (query.conversation !== undefined) {
        const threadId = query.conversation;
        return yield* paginateFrom(
          "messages.list",
          query,
          (api) => api.inbox.thread({ path: { threadId } }),
          ({ thread, messages }) => [
            messages.map((message) => threadMessage(thread, message)),
            {},
          ]
        );
      }
      if (query.state === "draft") {
        return yield* paginateFrom(
          "messages.list",
          query,
          (api) => api.compose.list(),
          (drafts) => [
            drafts
              .toSorted((a, b) => timeOf(b.updatedAt) - timeOf(a.updatedAt))
              .map(composeDraft),
            {},
          ]
        );
      }
      if (query.state === "scheduled") {
        return yield* paginateFrom(
          "messages.list",
          query,
          (api) => api.outbox.scheduled({ urlParams: { status: "scheduled" } }),
          (sends) => [
            sends
              .toSorted((a, b) => timeOf(a.sendAt) - timeOf(b.sendAt))
              .map(scheduledSend),
            {},
          ]
        );
      }
      yield* openPage("messages.list", query);
      return yield* unsupported(
        "For email pass conversation (a thread), or state draft or scheduled."
      );
    }),

  get: (id) =>
    Effect.gen(function* () {
      const found = yield* expectPrefix(id, ["mcmp", "mout"], TAKES);
      return yield* found.prefix === "mcmp"
        ? delegateWith(
            (api) =>
              api.compose.get({ path: { composeId: asCompose(found.id) } }),
            (draft) => ({ message: composeDraft(draft), thread: null })
          )
        : delegateWith(
            (api) =>
              api.outbox.scheduled({ urlParams: { status: "scheduled" } }),
            (sends) => {
              const send = sends.find((candidate) => candidate.id === id);
              return send === undefined
                ? HttpServerResponse.unsafeJson(
                    { _tag: "NotFound" },
                    { status: 404 }
                  )
                : { message: scheduledSend(send), thread: null };
            }
          );
    }),

  create: (payload) =>
    Effect.gen(function* () {
      if (payload.conversation !== undefined) {
        const threadId = payload.conversation;
        const body = bodyOf(payload);
        if (body === undefined) {
          return yield* delegateWith(
            (api) => api.drafts.request({ path: { threadId } }),
            () => null
          );
        }
        return yield* whenOk(threadOf(threadId), (detail) => {
          const draft = detail.draft;
          if (draft !== null && payload.draft === true) {
            return delegateWith(
              (api) =>
                api.drafts.edit({
                  path: { draftId: draft.id },
                  payload: { body },
                }),
              () => ({ ...replyDraft(detail.thread, draft), markdown: body })
            );
          }
          return sendReply(detail, {
            body,
            gapValues: payload.gapValues,
            recipients:
              payload.to === undefined
                ? undefined
                : { to: payload.to, cc: payload.cc ?? [] },
            sendAt: payload.sendAt,
          });
        });
      }
      if (payload.forward !== undefined) {
        const source = yield* expectPrefix(
          payload.forward,
          ["mmsg"],
          "an email message (mmsg_…)"
        );
        return yield* whenOk(
          delegate((api) =>
            api.compose.forward({ path: { messageId: source.id }, payload: {} })
          ),
          (prefill) => writeEmail(payload, prefill)
        );
      }
      if (payload.to === undefined) {
        return yield* unsupported(
          "Pass conversation (an email thread), forward, or to for a new email."
        );
      }
      return yield* writeEmail(payload, null);
    }),

  update: updateMail,
  delete: (id) =>
    Effect.gen(function* () {
      const found = yield* expectPrefix(id, ["mdrf", "mcmp", "mout"], TAKES);
      const removed = { id, restored: null };
      if (found.prefix === "mdrf") {
        return yield* delegateWith(
          (api) => api.drafts.discard({ path: { draftId: asDraft(found.id) } }),
          () => removed
        );
      }
      if (found.prefix === "mcmp") {
        return yield* delegateWith(
          (api) =>
            api.compose.remove({ path: { composeId: asCompose(found.id) } }),
          () => removed
        );
      }
      return yield* delegateWith(
        (api) => api.outbox.cancel({ path: { outboxId: asOutbox(found.id) } }),
        (restored) => ({
          id,
          restored:
            restored.source === "compose"
              ? composeDraft(restored.draft)
              : replyDraft(
                  { id: restored.threadId, subject: "" },
                  restored.draft
                ),
        })
      );
    }),

  send: ({ id, conversation, sendAt }) =>
    Effect.gen(function* () {
      const found = yield* expectPrefix(id, ["mdrf", "mcmp", "mout"], TAKES);
      if (found.prefix === "mout") {
        return yield* delegateWith(
          (api) =>
            api.outbox.sendNow({ path: { outboxId: asOutbox(found.id) } }),
          scheduledSend
        );
      }
      if (found.prefix === "mcmp") {
        return yield* whenOk(
          delegate((api) =>
            api.compose.get({ path: { composeId: asCompose(found.id) } })
          ),
          (draft) =>
            delegateWith(
              (api) =>
                api.compose.send({
                  path: { composeId: draft.id },
                  payload: { sendAt },
                }),
              (accepted) => acceptedSend(accepted, composeDraft(draft))
            )
        );
      }
      if (conversation === undefined) {
        return yield* unsupported(
          "Sending an email reply draft needs conversation, its thread."
        );
      }
      const thread = yield* expectTarget(
        conversation,
        ["Prefixed"],
        "an email thread (mthr_…)"
      );
      return yield* whenOk(threadOf(thread.id), (detail) =>
        detail.draft?.id === id
          ? sendReply(detail, { sendAt })
          : unsupported(`${id} is not the reply draft of ${thread.id}.`)
      );
    }),
};
