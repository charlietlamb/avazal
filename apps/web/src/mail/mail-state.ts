import type { InboxPage } from "@avazal/schema/mail";
import type {
  DraftId,
  DraftRecipients,
  ReplyRequest,
  SenderOverride,
  SmartLabelId,
  ThreadAction,
  ThreadDetail,
  ThreadRow,
} from "@avazal/schema/mail-ai";
import type { AttachmentInput } from "@/mail/compose-attachments";
import type { DraftRequest } from "@/mail/draft-view";
import type { LabelChoice } from "@/mail/thread-labels";

export type InboxState =
  | { readonly status: "loading" }
  | { readonly status: "error"; readonly error: unknown }
  | {
      readonly status: "ready";
      readonly page: InboxPage;
      readonly pending: boolean;
    };

export type ThreadState =
  | { readonly status: "closed" }
  | { readonly status: "loading"; readonly row: ThreadRow | null }
  | { readonly status: "missing" }
  | {
      readonly status: "error";
      readonly error: unknown;
      readonly row: ThreadRow | null;
    }
  | { readonly status: "ready"; readonly detail: ThreadDetail };

export interface DraftEdit {
  readonly attachments: readonly AttachmentInput[];
  readonly body: string;
  readonly recipients: DraftRecipients;
}

export interface DraftActions {
  readonly discard: (draftId: DraftId) => Promise<void>;
  readonly keep: (draftId: DraftId) => Promise<void>;
  readonly request: (detail: ThreadDetail) => void;
  readonly requests: Readonly<Record<string, DraftRequest>>;
  readonly save: (draftId: DraftId, edit: DraftEdit) => Promise<void>;
  readonly send: (threadId: string, reply: ReplyRequest) => Promise<void>;
}

export interface UndoSend {
  readonly available: () => boolean;
  readonly run: () => void;
}

export interface MailActions {
  readonly act: (threadId: string, action: ThreadAction) => void;
  readonly connect: () => void;
  readonly drafts: DraftActions;
  readonly overridePending: boolean;
  readonly retry: () => void;
  readonly setLabel: (
    detail: ThreadDetail,
    labelId: SmartLabelId,
    choice: LabelChoice
  ) => void;
  readonly setOverride: (
    thread: ThreadRow,
    override: SenderOverride | null
  ) => void;
  readonly undoSend: UndoSend;
}
