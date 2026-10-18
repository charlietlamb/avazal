import {
  type Draft,
  DraftId,
  MessageId,
  type Thread,
  ThreadId,
} from "@avazal/schema/mail";
import type { DateTime } from "effect";
import type { MailClient } from "@/mail/mail-client";
import { mailCounts, threadById, threadsForView } from "@/mail/mail-selectors";
import { type MailInput, type MailState, reduce } from "@/mail/mail-state";

const QUESTION_OPENER = /^(can|could|would|will|do|does|are|is|should)\b/i;
const SENTENCE_END = /[.?!]$/;
const SIGN_OFF = "Thanks,\nCharlie";
const SENTENCE_BREAK = /[.?!]\s+|\n+/;

const lastSentence = (text: string) =>
  text.split(SENTENCE_BREAK).at(-1)?.trim() ?? "";

const finishInMyVoice = (body: string) => {
  const trimmed = body.trimEnd();
  if (trimmed === "") {
    return body;
  }
  if (trimmed.endsWith("Charlie")) {
    return trimmed;
  }
  const punctuation = QUESTION_OPENER.test(lastSentence(trimmed)) ? "?" : ".";
  const closed = SENTENCE_END.test(trimmed)
    ? trimmed
    : `${trimmed}${punctuation}`;
  return `${closed}\n\n${SIGN_OFF}`;
};

export const createFixtureClient = (
  initial: MailState,
  now: () => DateTime.Utc
): MailClient => {
  let state = initial;
  let sequence = 0;
  const nextId = (prefix: string) => {
    sequence += 1;
    return `${prefix}_local_${sequence}`;
  };
  const dispatch = (input: MailInput) => {
    state = reduce(state, input);
    return Promise.resolve();
  };
  const sent = () => ({ at: now(), messageId: MessageId.make(nextId("msg")) });

  return {
    now,
    self: initial.self,
    listThreads: (view) => Promise.resolve(threadsForView(state, view)),
    getThread: (threadId) =>
      Promise.resolve<Thread | null>(threadById(state, threadId) ?? null),
    counts: () => Promise.resolve(mailCounts(state)),
    listCompose: () => Promise.resolve(state.compose),
    getCompose: (draftId) =>
      Promise.resolve<Draft | null>(
        state.compose.find((draft) => draft.id === draftId) ?? null
      ),
    apply: dispatch,
    markDone: (threadId) => dispatch({ _tag: "MarkDone", threadId, at: now() }),
    remind: (threadId, at) => dispatch({ _tag: "Remind", threadId, at }),
    keepDraft: (threadId) => dispatch({ _tag: "KeepDraft", threadId }),
    updateDraft: (threadId) => dispatch({ _tag: "UpdateDraft", threadId }),
    saveDraft: (threadId, body) =>
      dispatch({ _tag: "SaveDraft", threadId, body }),
    send: (threadId) => dispatch({ _tag: "SendDraft", threadId, ...sent() }),
    scheduleDraft: (threadId, at) =>
      dispatch({ _tag: "ScheduleDraft", threadId, at }),
    sendFollowUpNow: (threadId) =>
      dispatch({ _tag: "SendFollowUpNow", threadId, ...sent() }),
    rescheduleFollowUp: (threadId, at) =>
      dispatch({ _tag: "RescheduleFollowUp", threadId, at }),
    cancelFollowUp: (threadId) =>
      dispatch({ _tag: "CancelFollowUp", threadId }),
    skipInbox: (rule) => dispatch({ _tag: "SkipInbox", rule, at: now() }),
    startCompose: async () => {
      const draft: Draft = {
        id: DraftId.make(nextId("drf")),
        threadId: ThreadId.make(nextId("thr")),
        kind: "new",
        to: [],
        cc: [],
        bcc: [],
        subject: "",
        body: "",
        basedOn: null,
        status: { _tag: "editing" },
      };
      await dispatch({ _tag: "StartCompose", draft });
      return draft;
    },
    saveCompose: (draftId, fields) =>
      dispatch({ _tag: "SaveCompose", draftId, fields }),
    closeCompose: (draftId) => dispatch({ _tag: "CloseCompose", draftId }),
    sendCompose: (draftId) =>
      dispatch({ _tag: "SendCompose", draftId, ...sent() }),
    finishInMyVoice: (body) => Promise.resolve(finishInMyVoice(body)),
  };
};
