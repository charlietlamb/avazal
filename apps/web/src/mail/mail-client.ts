import type {
  Contact,
  Draft,
  DraftId,
  MailEvent,
  Thread,
  ThreadId,
} from "@avazal/schema/mail";
import type { DateTime } from "effect";
import type { MailCounts } from "@/mail/mail-selectors";
import type { ComposeFields } from "@/mail/mail-state";
import type { ViewId } from "@/mail/views";

export interface MailClient {
  readonly apply: (event: MailEvent) => Promise<void>;
  readonly cancelFollowUp: (threadId: ThreadId) => Promise<void>;
  readonly closeCompose: (draftId: DraftId) => Promise<void>;
  readonly counts: () => Promise<MailCounts>;
  readonly finishInMyVoice: (body: string) => Promise<string>;
  readonly getCompose: (draftId: DraftId) => Promise<Draft | null>;
  readonly getThread: (threadId: ThreadId) => Promise<Thread | null>;
  readonly keepDraft: (threadId: ThreadId) => Promise<void>;
  readonly listCompose: () => Promise<readonly Draft[]>;
  readonly listThreads: (view: ViewId) => Promise<readonly Thread[]>;
  readonly markDone: (threadId: ThreadId) => Promise<void>;
  readonly now: () => DateTime.Utc;
  readonly remind: (threadId: ThreadId, until: DateTime.Utc) => Promise<void>;
  readonly rescheduleFollowUp: (
    threadId: ThreadId,
    sendAt: DateTime.Utc
  ) => Promise<void>;
  readonly saveCompose: (
    draftId: DraftId,
    fields: ComposeFields
  ) => Promise<void>;
  readonly saveDraft: (threadId: ThreadId, body: string) => Promise<void>;
  readonly scheduleDraft: (
    threadId: ThreadId,
    at: DateTime.Utc
  ) => Promise<void>;
  readonly self: Contact;
  readonly send: (threadId: ThreadId) => Promise<void>;
  readonly sendCompose: (draftId: DraftId) => Promise<void>;
  readonly sendFollowUpNow: (threadId: ThreadId) => Promise<void>;
  readonly skipInbox: (rule: string) => Promise<void>;
  readonly startCompose: () => Promise<Draft>;
  readonly updateDraft: (threadId: ThreadId) => Promise<void>;
}
