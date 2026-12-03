import { SearchSort, SearchType } from "@avazal/schema/chat/api/search";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import { LaterState } from "@avazal/schema/chat/messages/saved";
import { Option, Schema } from "effect";
import {
  conversationPanel,
  panelParam,
} from "@/chat/search/chat-search-patches";
import { isDateFilter } from "@/chat/search/search-filters";
import { taskItemOf, taskItemParam } from "@/chat/surfaces/task-item";
import {
  ACTIVITY_TABS,
  type ChatSearch,
  type ChatSearchInput,
  DETAILS_TABS,
  DIRECTORY_TABS,
  DRAFTS_TABS,
  type ShownActivityTab,
  VIEWS,
} from "@/chat/view/chat-view";
import {
  commentsPaneOf,
  commentsParam,
} from "@/documents/canvas/comments/comments-pane-search";
import { isPaneId } from "@/objects/object-pane-search";

const decodeWorkspace = Schema.decodeUnknownOption(ChatWorkspaceId);
const decodeConversation = Schema.decodeUnknownOption(ConversationId);
const decodeExternal = Schema.decodeUnknownOption(ExternalId);
const decodeTab = Schema.decodeUnknownOption(Schema.Literal(...ACTIVITY_TABS));
const decodeDirectoryTab = Schema.decodeUnknownOption(
  Schema.Literal(...DIRECTORY_TABS)
);
const decodeDetailsTab = Schema.decodeUnknownOption(
  Schema.Literal(...DETAILS_TABS)
);
const decodeSearchType = Schema.decodeUnknownOption(SearchType);
const decodeSort = Schema.decodeUnknownOption(SearchSort);
const decodeView = Schema.decodeUnknownOption(Schema.Literal(...VIEWS));
const decodeDraftsTab = Schema.decodeUnknownOption(
  Schema.Literal(...DRAFTS_TABS)
);
const decodeLaterState = Schema.decodeUnknownOption(LaterState);
const decodeQuery = Schema.decodeUnknownOption(Schema.String);

const activityParams = (search: ChatSearchInput): ChatSearch => {
  const tab = Option.getOrElse(
    decodeTab(search.tab),
    (): ShownActivityTab => "unread"
  );
  const open = Option.getOrUndefined(decodeConversation(search.open));
  const thread = open
    ? Option.getOrUndefined(decodeExternal(search.thread))
    : undefined;
  return {
    ...(tab === "unread" ? {} : { tab }),
    ...(open ? { open } : {}),
    ...(thread ? { thread } : {}),
  };
};

const searchParams = (search: ChatSearchInput): ChatSearch => {
  const q = Option.getOrElse(decodeQuery(search.q), () => "");
  const type = Option.getOrUndefined(decodeSearchType(search.type));
  const from = Option.getOrUndefined(decodeExternal(search.from));
  const place = Option.getOrUndefined(decodeConversation(search.in));
  const sort = Option.getOrUndefined(decodeSort(search.sort));
  return {
    view: "search",
    ...(q === "" ? {} : { q }),
    ...(type && type !== "all" ? { type } : {}),
    ...(from ? { from } : {}),
    ...(place ? { in: place } : {}),
    ...(isDateFilter(search.date) ? { date: search.date } : {}),
    ...(sort && sort !== "relevant" ? { sort } : {}),
  };
};

const viewParams = (search: ChatSearchInput): ChatSearch => {
  const view = Option.getOrUndefined(decodeView(search.view));
  switch (view) {
    case "huddles":
    case "owed":
      return { view };
    case "drafts": {
      const box = Option.getOrUndefined(decodeDraftsTab(search.box));
      return { view, ...(box && box !== "drafts" ? { box } : {}) };
    }
    case "later": {
      const later = Option.getOrUndefined(decodeLaterState(search.later));
      return { view, ...(later && later !== "in_progress" ? { later } : {}) };
    }
    case "directory": {
      const dir = Option.getOrUndefined(decodeDirectoryTab(search.dir));
      return { view, ...(dir && dir !== "people" ? { dir } : {}) };
    }
    case "search":
      return searchParams(search);
    default:
      return activityParams(search);
  }
};

const conversationParams = (
  conversation: ConversationId,
  search: ChatSearchInput
): ChatSearch => {
  const item = taskItemOf(search);
  const thread = item
    ? undefined
    : Option.getOrUndefined(decodeExternal(search.thread));
  const message = Option.getOrUndefined(decodeExternal(search.message));
  const details = Option.getOrUndefined(decodeDetailsTab(search.details));
  const shown = conversationPanel({ panel: search.panel });
  const panel = panelParam(shown);
  const comments =
    shown.kind === "canvas" ? commentsParam(commentsPaneOf(search)) : undefined;
  return {
    conversation,
    ...(item ? { item: taskItemParam(item) } : {}),
    ...(item && search.full === true ? { full: true as const } : {}),
    ...(comments ? { comments } : {}),
    ...(thread ? { thread } : {}),
    ...(message ? { message } : {}),
    ...(details ? { details } : {}),
    ...(panel ? { panel } : {}),
  };
};

export const validateChatSearch = (search: ChatSearchInput): ChatSearch => {
  const conversation = Option.getOrUndefined(
    decodeConversation(search.conversation)
  );
  const workspace = Option.getOrUndefined(decodeWorkspace(search.workspace));
  const profile = Option.getOrUndefined(decodeExternal(search.profile));
  const pane = isPaneId(search.pane);
  const error = Option.getOrUndefined(
    decodeQuery(search.error).pipe(Option.filter((code) => code !== ""))
  );
  return {
    ...(workspace ? { workspace } : {}),
    ...(conversation
      ? conversationParams(conversation, {
          ...search,
          thread: profile || pane ? undefined : search.thread,
        })
      : viewParams(search)),
    ...(profile ? { profile } : {}),
    ...(error ? { error } : {}),
  };
};
