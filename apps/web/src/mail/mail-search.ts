import { SmartLabelId, Tab } from "@avazal/schema/mail-ai";
import type { SearchSchemaInput } from "@tanstack/react-router";
import { Option, Schema } from "effect";
import type { MailView } from "@/mail/mail-view";
import { DEFAULT_TAB } from "@/mail/tabs";

export interface MailSearch {
  readonly label?: SmartLabelId;
  readonly tab: Tab;
  readonly thread?: string;
}

const decodeTab = Schema.decodeUnknownOption(Tab);
const decodeLabel = Schema.decodeUnknownOption(SmartLabelId);

export interface MailSearchInput extends SearchSchemaInput {
  readonly label?: unknown;
  readonly tab?: unknown;
  readonly thread?: unknown;
}

export const validateMailSearch = (search: MailSearchInput): MailSearch => {
  const tab = Option.getOrElse(decodeTab(search.tab), () => DEFAULT_TAB);
  const label = Option.getOrUndefined(decodeLabel(search.label));
  const thread =
    typeof search.thread === "string" && search.thread.length > 0
      ? search.thread
      : undefined;
  return {
    tab,
    ...(label ? { label } : {}),
    ...(thread ? { thread } : {}),
  };
};

export const mailView = (search: MailSearch): MailView =>
  search.label ? { label: search.label } : { tab: search.tab };
