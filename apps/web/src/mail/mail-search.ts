import {
  ComposeDraftId,
  Folder,
  InboxTab,
  SmartLabelId,
} from "@avazal/schema/mail-ai";
import { OutboxId } from "@avazal/schema/outbox";
import type { SearchSchemaInput } from "@tanstack/react-router";
import { Option, Schema } from "effect";
import { type MailView, SCHEDULED_VIEW } from "@/mail/mail-view";
import { DEFAULT_TAB } from "@/mail/tabs";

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
  readonly label?: SmartLabelId;
  readonly send?: OutboxId;
  readonly tab: InboxTab;
  readonly thread?: string;
}

const decodeTab = Schema.decodeUnknownOption(InboxTab);
const decodeLabel = Schema.decodeUnknownOption(SmartLabelId);
const decodeFolder = Schema.decodeUnknownOption(MailFolder);
const decodeCompose = Schema.decodeUnknownOption(ComposeTarget);
const decodeSend = Schema.decodeUnknownOption(OutboxId);

export interface MailSearchInput extends SearchSchemaInput {
  readonly compose?: unknown;
  readonly folder?: unknown;
  readonly label?: unknown;
  readonly send?: unknown;
  readonly tab?: unknown;
  readonly thread?: unknown;
}

const threadParam = (value: unknown) =>
  typeof value === "string" && value.length > 0 ? value : undefined;

export const searchThread = ({
  compose,
  thread,
}: Pick<MailSearchInput, "compose" | "thread">) =>
  Option.isSome(decodeCompose(compose)) ? undefined : threadParam(thread);

export const validateMailSearch = (search: MailSearchInput): MailSearch => {
  const tab = Option.getOrElse(decodeTab(search.tab), () => DEFAULT_TAB);
  const label = Option.getOrUndefined(decodeLabel(search.label));
  const folder = Option.getOrUndefined(decodeFolder(search.folder));
  const compose = Option.getOrUndefined(decodeCompose(search.compose));
  const send =
    folder === "scheduled"
      ? Option.getOrUndefined(decodeSend(search.send))
      : undefined;
  const thread = threadParam(search.thread);
  return {
    tab,
    ...(label ? { label } : {}),
    ...(folder ? { folder } : {}),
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
  return search.label ? { label: search.label } : { tab: search.tab };
};
