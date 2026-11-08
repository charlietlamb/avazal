import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { createContext, use } from "react";

const TRAILING_SLASH = /\/$/;
const NONE: ReadonlyMap<string, string> = new Map();

const keyOf = (url: string) => url.replace(TRAILING_SLASH, "");

export const LinkTitles = createContext<ReadonlyMap<string, string>>(NONE);

export const linkTitlesOf = (
  attachments: ChatMessage["attachments"]
): ReadonlyMap<string, string> =>
  new Map(
    attachments.flatMap((attachment) =>
      attachment._tag === "Unfurl" && attachment.title !== null
        ? [[keyOf(attachment.url), attachment.title] as const]
        : []
    )
  );

export const useLinkTitle = (url: string) =>
  use(LinkTitles).get(keyOf(url)) ?? null;
