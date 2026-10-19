import type { InboxPage } from "@avazal/schema/mail";
import type { SenderOverride, ThreadDetail } from "@avazal/schema/mail-ai";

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
  readonly overrideFailed: boolean;
  readonly overridePending: boolean;
  readonly retry: () => void;
  readonly setOverride: (
    detail: ThreadDetail,
    override: SenderOverride | null
  ) => void;
}
