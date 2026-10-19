import type { InboxPage } from "@avazal/schema/mail";
import type {
  SenderOverride,
  SmartLabelId,
  ThreadDetail,
} from "@avazal/schema/mail-ai";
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

export interface MailActions {
  readonly connect: () => void;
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
    detail: ThreadDetail,
    override: SenderOverride | null
  ) => void;
}
