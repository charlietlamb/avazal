import { ComposeDraftId, Folder, InboxTab } from "@avazal/schema/mail/ai";
import { OutboxId } from "@avazal/schema/mail/sending/outbox";
import type { SearchSchemaInput } from "@tanstack/react-router";
import { Option, Schema } from "effect";
import { DEFAULT_TAB } from "@/mail/inbox/tabs";
import { type MailView, SCHEDULED_VIEW } from "@/mail/state/mail-view";

export const ComposeTarget = Schema.Union(
  Schema.Literal("new"),
  ComposeDraftId
);
export type ComposeTarget = typeof ComposeTarget.Type;

const MailFolder = Schema.Union(Folder, Schema.Literal("scheduled"));
type MailFolder = typeof MailFolder.Type;

export interface MailSearch {
  readonly compose?: ComposeTarget;
  readonly folder?: MailFolder;
  readonly mailbox?: string;
  readonly send?: OutboxId;
  readonly tab: InboxTab;
  readonly thread?: string;
}

const decodeTab = Schema.decodeUnknownOption(InboxTab);
const decodeFolder = Schema.decodeUnknownOption(MailFolder);
const decodeCompose = Schema.decodeUnknownOption(ComposeTarget);
const decodeSend = Schema.decodeUnknownOption(OutboxId);

export interface MailSearchInput extends SearchSchemaInput {
  readonly compose?: unknown;
  readonly folder?: unknown;
  readonly mailbox?: unknown;
  readonly send?: unknown;
  readonly tab?: unknown;
  readonly thread?: unknown;
}

const textParam = (value: unknown) =>
  typeof value === "string" && value.length > 0 ? value : undefined;

export const validateMailSearch = (search: MailSearchInput): MailSearch => {
  const tab = Option.getOrElse(decodeTab(search.tab), () => DEFAULT_TAB);
  const folder = Option.getOrUndefined(decodeFolder(search.folder));
  const compose = Option.getOrUndefined(decodeCompose(search.compose));
  const send =
    folder === "scheduled"
      ? Option.getOrUndefined(decodeSend(search.send))
      : undefined;
  const thread = textParam(search.thread);
  const mailbox = textParam(search.mailbox);
  return {
    tab,
    ...(folder ? { folder } : {}),
    ...(mailbox && !folder ? { mailbox } : {}),
    ...(compose ? { compose } : {}),
    ...(thread && !compose ? { thread } : {}),
    ...(send && !compose && !thread ? { send } : {}),
  };
};

export const mailView = (search: MailSearch): MailView => {
  if (search.folder === "scheduled") {
    return SCHEDULED_VIEW;
  }
  if (search.folder) {
    return { folder: search.folder };
  }
  return search.mailbox
    ? { tab: search.tab, mailbox: search.mailbox }
    : { tab: search.tab };
};
