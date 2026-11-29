import { ExternalId } from "@avazal/schema/chat/ids";
import { Option, Schema } from "effect";

export type CommentsPane =
  | { readonly view: "all" }
  | { readonly view: "new"; readonly block: string }
  | { readonly view: "thread"; readonly threadId: ExternalId };

const ALL = "all";
const NEW = "new:";
const THREAD = "thread:";

const decodeExternal = Schema.decodeUnknownOption(ExternalId);

export const commentsPaneOf = (search: {
  readonly comments?: unknown;
}): CommentsPane | null => {
  const raw = search.comments;
  if (typeof raw !== "string") {
    return null;
  }
  if (raw === ALL) {
    return { view: "all" };
  }
  if (raw.startsWith(NEW) && raw.length > NEW.length) {
    return { view: "new", block: raw.slice(NEW.length) };
  }
  const threadId = raw.startsWith(THREAD)
    ? Option.getOrNull(decodeExternal(raw.slice(THREAD.length)))
    : null;
  return threadId === null ? null : { view: "thread", threadId };
};

export const commentsParam = (pane: CommentsPane | null) => {
  if (pane === null) {
    return;
  }
  switch (pane.view) {
    case "all":
      return ALL;
    case "new":
      return `${NEW}${pane.block}`;
    default:
      return `${THREAD}${pane.threadId}`;
  }
};
