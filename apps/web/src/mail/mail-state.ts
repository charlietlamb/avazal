import type { InboxPage } from "@avazal/schema/mail";
import type {
  DraftId,
  ReplyRequest,
  SenderOverride,
  SmartLabelId,
  ThreadDetail,
  ThreadRow,
} from "@avazal/schema/mail-ai";
import type { DraftRequest } from "@/mail/draft-view";
import type { LabelChoice } from "@/mail/thread-labels";

export type InboxState =
  | { readonly status: "loading" }
  | { readonly status: "error" }
  | { readonly status: "ready"; readonly page: InboxPage };

export type ThreadState =
  | { readonly status: "closed" }
  | { readonly status: "loading" }
  | { readonly status: "missing" }
  | { readonly status: "error" }
  | { readonly status: "ready"; readonly detail: ThreadDetail };

export interface DraftActions {
  readonly discard: (draftId: DraftId) => Promise<void>;
  readonly keep: (draftId: DraftId) => Promise<void>;
  readonly request: (detail: ThreadDetail) => void;
  readonly requests: Readonly<Record<string, DraftRequest>>;
  readonly save: (draftId: DraftId, body: string) => Promise<void>;
  readonly send: (threadId: string, reply: ReplyRequest) => Promise<void>;
}

export interface MailActions {
  readonly archive: (threadId: string) => void;
  readonly archiveFailed: boolean;
  readonly connect: () => void;
  readonly connectError: string | null;
  readonly drafts: DraftActions;
  readonly labelFailed: boolean;
  readonly overrideFailed: boolean;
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
}
