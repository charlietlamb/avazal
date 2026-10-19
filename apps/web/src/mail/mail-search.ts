import {
  ComposeDraftId,
  Folder,
  SmartLabelId,
  Tab,
} from "@avazal/schema/mail-ai";
import type { SearchSchemaInput } from "@tanstack/react-router";
import { Option, Schema } from "effect";
import type { MailView } from "@/mail/mail-view";
import { DEFAULT_TAB } from "@/mail/tabs";

export const ComposeTarget = Schema.Union(
  Schema.Literal("new"),
  ComposeDraftId
);
export type ComposeTarget = typeof ComposeTarget.Type;

export interface MailSearch {
  readonly compose?: ComposeTarget;
  readonly folder?: Folder;
  readonly label?: SmartLabelId;
  readonly tab: Tab;
  readonly thread?: string;
}

const decodeTab = Schema.decodeUnknownOption(Tab);
const decodeLabel = Schema.decodeUnknownOption(SmartLabelId);
const decodeFolder = Schema.decodeUnknownOption(Folder);
const decodeCompose = Schema.decodeUnknownOption(ComposeTarget);

export interface MailSearchInput extends SearchSchemaInput {
  readonly compose?: unknown;
  readonly folder?: unknown;
  readonly label?: unknown;
  readonly tab?: unknown;
  readonly thread?: unknown;
}

export const validateMailSearch = (search: MailSearchInput): MailSearch => {
  const tab = Option.getOrElse(decodeTab(search.tab), () => DEFAULT_TAB);
  const label = Option.getOrUndefined(decodeLabel(search.label));
  const folder = Option.getOrUndefined(decodeFolder(search.folder));
  const compose = Option.getOrUndefined(decodeCompose(search.compose));
  const thread =
    typeof search.thread === "string" && search.thread.length > 0
      ? search.thread
      : undefined;
  return {
    tab,
    ...(label ? { label } : {}),
    ...(folder ? { folder } : {}),
    ...(compose ? { compose } : {}),
    ...(thread && !compose ? { thread } : {}),
  };
};

export const mailView = (search: MailSearch): MailView => {
  if (search.folder) {
    return { folder: search.folder };
  }
  return search.label ? { label: search.label } : { tab: search.tab };
};
