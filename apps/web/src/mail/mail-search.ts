import { Tab } from "@avazal/schema/mail-ai";
import type { SearchSchemaInput } from "@tanstack/react-router";
import { Option, Schema } from "effect";
import { DEFAULT_TAB } from "@/mail/tabs";

export interface MailSearch {
  readonly tab: Tab;
  readonly thread?: string;
}

const decodeTab = Schema.decodeUnknownOption(Tab);

export interface MailSearchInput extends SearchSchemaInput {
  readonly tab?: unknown;
  readonly thread?: unknown;
}

export const validateMailSearch = (search: MailSearchInput): MailSearch => {
  const tab = Option.getOrElse(decodeTab(search.tab), () => DEFAULT_TAB);
  return typeof search.thread === "string" && search.thread.length > 0
    ? { tab, thread: search.thread }
    : { tab };
};
