import type {
  Contact,
  Draft,
  DraftId,
  MailEvent,
  MessageId,
  Thread,
  ThreadId,
} from "@avazal/schema/mail";
import type { DateTime } from "effect";
import { isDraftStale, latestInbound, outgoingMessage } from "@/mail/thread";

export interface MailState {
  readonly compose: readonly Draft[];
  readonly self: Contact;
  readonly threads: readonly Thread[];
}

type ThreadCommand<Tag extends string, Fields = object> = {
  readonly _tag: Tag;
  readonly threadId: ThreadId;
} & Fields;

interface At {
  readonly at: DateTime.Utc;
}
interface Sent extends At {
  readonly messageId: MessageId;
}

export type ComposeFields = Pick<
  Draft,
  "to" | "cc" | "bcc" | "subject" | "body"
>;

type MailCommand =
  | ThreadCommand<"MarkDone", At>
  | ThreadCommand<"Remind", At>
  | ThreadCommand<"KeepDraft">
  | ThreadCommand<"UpdateDraft">
  | ThreadCommand<"SaveDraft", { readonly body: string }>
  | ThreadCommand<"SendDraft", Sent>
  | ThreadCommand<"ScheduleDraft", At>
  | ThreadCommand<"SendFollowUpNow", Sent>
  | ThreadCommand<"RescheduleFollowUp", At>
  | ThreadCommand<"CancelFollowUp">
  | {
      readonly _tag: "SkipInbox";
      readonly rule: string;
      readonly at: DateTime.Utc;
    }
  | { readonly _tag: "StartCompose"; readonly draft: Draft }
  | {
      readonly _tag: "SaveCompose";
      readonly draftId: DraftId;
      readonly fields: ComposeFields;
    }
  | { readonly _tag: "CloseCompose"; readonly draftId: DraftId }
  | ({ readonly _tag: "SendCompose"; readonly draftId: DraftId } & Sent);

export type MailInput = MailCommand | MailEvent;

const mapThread = (
  state: MailState,
  threadId: ThreadId,
  update: (thread: Thread) => Thread
): MailState => ({
  ...state,
  threads: state.threads.map((thread) =>
    thread.id === threadId ? update(thread) : thread
  ),
});

const withDraft = (
  thread: Thread,
  update: (draft: Draft) => Partial<Draft>
): Thread =>
  thread.draft
    ? { ...thread, draft: { ...thread.draft, ...update(thread.draft) } }
    : thread;

const applyRevision = (thread: Thread): Thread => {
  const revision = thread.revision;
  if (!revision) {
    return thread;
  }
  return {
    ...withDraft(thread, () => revision),
    revision: undefined,
  };
};

const sendDraft = (
  state: MailState,
  thread: Thread,
  { at, messageId }: Sent
): Thread => {
  if (!thread.draft || isDraftStale(thread, state.self)) {
    return thread;
  }
  const message = outgoingMessage({
    draft: thread.draft,
    self: state.self,
    id: messageId,
    threadId: thread.id,
    at,
  });
  return {
    ...thread,
    messages: [...thread.messages, message],
    draft: undefined,
    revision: undefined,
    triage: "waiting",
    status: { _tag: "inbox" },
    waiting: { since: at },
  };
};

const sendFollowUp = (
  state: MailState,
  thread: Thread,
  { at, messageId }: Sent
): Thread => {
  if (!thread.followUp) {
    return thread;
  }
  const to = thread.participants.filter(
    (contact) => contact.email !== state.self.email
  );
  const message = outgoingMessage({
    draft: { to, cc: [], body: thread.followUp.body },
    self: state.self,
    id: messageId,
    threadId: thread.id,
    at,
  });
  return {
    ...thread,
    messages: [...thread.messages, message],
    followUp: undefined,
    waiting: { since: at, typicalReply: thread.waiting?.typicalReply },
  };
};

const sendCompose = (
  state: MailState,
  draftId: DraftId,
  sent: Sent
): MailState => {
  const draft = state.compose.find((candidate) => candidate.id === draftId);
  if (!draft || draft.to.length === 0) {
    return state;
  }
  const message = outgoingMessage({
    draft,
    self: state.self,
    id: sent.messageId,
    threadId: draft.threadId,
    at: sent.at,
  });
  const thread: Thread = {
    id: draft.threadId,
    subject: draft.subject ?? "(no subject)",
    triage: "waiting",
    status: { _tag: "inbox" },
    participants: [state.self, ...draft.to, ...draft.cc],
    messages: [message],
    waiting: { since: sent.at },
  };
  return {
    ...state,
    threads: [thread, ...state.threads],
    compose: state.compose.filter((candidate) => candidate.id !== draftId),
  };
};

const isUntouched = (draft: Draft) =>
  draft.to.length === 0 &&
  draft.cc.length === 0 &&
  draft.bcc.length === 0 &&
  (draft.subject ?? "").trim() === "" &&
  draft.body.trim() === "";

const closeCompose = (state: MailState, draftId: DraftId): MailState => ({
  ...state,
  compose: state.compose.filter(
    (draft) => draft.id !== draftId || !isUntouched(draft)
  ),
});

const applyEvent = (state: MailState, event: MailEvent): MailState => {
  if (event.type === "message.synced") {
    return mapThread(state, event.message.threadId, (thread) => ({
      ...thread,
      messages: [...thread.messages, event.message],
    }));
  }
  return mapThread(state, event.threadId, (thread) => {
    const classified: Thread = {
      ...thread,
      triage: event.triage,
      category: event.category,
      status: { _tag: "inbox" },
    };
    if (!event.draft) {
      return classified;
    }
    if (thread.draft) {
      return {
        ...classified,
        revision: { body: event.draft.body, basedOn: event.messageId },
      };
    }
    return { ...classified, draft: event.draft };
  });
};

const applyThreadCommand = (
  state: MailState,
  command: Extract<MailCommand, { readonly threadId: ThreadId }>
): MailState =>
  mapThread(state, command.threadId, (thread) => {
    switch (command._tag) {
      case "MarkDone":
        return { ...thread, status: { _tag: "done", at: command.at } };
      case "Remind":
        return { ...thread, status: { _tag: "reminder", at: command.at } };
      case "KeepDraft":
        return withDraft(thread, (draft) => ({
          basedOn: latestInbound(thread, state.self)?.id ?? draft.basedOn,
        }));
      case "UpdateDraft":
        return applyRevision(thread);
      case "SaveDraft":
        return withDraft(thread, () => ({ body: command.body }));
      case "SendDraft":
        return sendDraft(state, thread, command);
      case "ScheduleDraft":
        return withDraft(thread, () => ({
          status: { _tag: "scheduled", at: command.at },
        }));
      case "SendFollowUpNow":
        return sendFollowUp(state, thread, command);
      case "RescheduleFollowUp":
        return thread.followUp
          ? { ...thread, followUp: { ...thread.followUp, sendAt: command.at } }
          : thread;
      case "CancelFollowUp":
        return { ...thread, followUp: undefined };
      default:
        return thread;
    }
  });

export const reduce = (state: MailState, input: MailInput): MailState => {
  if ("type" in input) {
    return applyEvent(state, input);
  }
  switch (input._tag) {
    case "SkipInbox":
      return {
        ...state,
        threads: state.threads.map((thread) =>
          thread.skipSuggestion === input.rule && thread.status._tag === "inbox"
            ? { ...thread, status: { _tag: "done", at: input.at } }
            : thread
        ),
      };
    case "StartCompose":
      return { ...state, compose: [input.draft, ...state.compose] };
    case "SaveCompose":
      return {
        ...state,
        compose: state.compose.map((draft) =>
          draft.id === input.draftId ? { ...draft, ...input.fields } : draft
        ),
      };
    case "CloseCompose":
      return closeCompose(state, input.draftId);
    case "SendCompose":
      return sendCompose(state, input.draftId, input);
    default:
      return applyThreadCommand(state, input);
  }
};
