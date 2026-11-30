import type { Conversation } from "@avazal/schema/chat/chat";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { displayText } from "@avazal/schema/chat/messages/emoji-text";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import type { DocumentId } from "@avazal/schema/documents/documents";
import {
  type FieldKind,
  type FieldRole,
  type FieldValue,
  fieldWithRole,
  type Task,
  type TaskField,
  type TaskRef,
} from "@avazal/schema/tasks/tasks";
import type { GithubCandidate } from "@avazal/schema/tasks/work";
import { Schema } from "effect";
import { storedStore } from "@/lib/storage/stored-schema";
import { parseValueInput } from "@/tasks/cells/value-input";

export type GithubLink = Pick<GithubCandidate, "kind" | "url"> & {
  readonly label: string;
};

export interface ItemDraft {
  readonly context: string;
  readonly documents: readonly DocumentId[];
  readonly message: TaskRef | null;
  readonly title: string;
  readonly values: Task["values"];
}

export const EMPTY_DRAFT: ItemDraft = {
  context: "",
  documents: [],
  message: null,
  title: "",
  values: {},
};

const PILL_KINDS: ReadonlySet<FieldKind> = new Set([
  "Choice",
  "Person",
  "Date",
]);

const ROLE_ORDER: readonly (FieldRole | null)[] = [
  "assignee",
  "due",
  "priority",
  "status",
];

const rank = (field: TaskField) => {
  const at = ROLE_ORDER.indexOf(field.role);
  return at < 0 ? ROLE_ORDER.length : at;
};

export const itemFields = (fields: readonly TaskField[], loading = false) => {
  const usable = fields.filter((field) => field.editable || loading);
  const pills = usable
    .filter((field) => field.role !== "done" && PILL_KINDS.has(field.type._tag))
    .toSorted((a, b) => rank(a) - rank(b));
  return {
    context: usable.find(
      (field) => field.role === null && field.type._tag === "Text"
    ),
    message: usable.find(
      (field) => field.type._tag === "Ref" && field.type.accepts === "message"
    ),
    roles: pills.filter((field) => field.role !== null),
    rest: pills.filter((field) => field.role === null),
  };
};

const textValue = (raw: string) => {
  const value = parseValueInput("Text", raw, 0);
  return value?._tag === "Text" ? value : null;
};

export const draftValues = (
  draft: ItemDraft,
  fields: readonly TaskField[]
): Task["values"] | null => {
  const title = fieldWithRole(fields, "title");
  const titleValue = textValue(draft.title);
  if (title === undefined || titleValue === null) {
    return null;
  }
  const { context, message } = itemFields(fields);
  const contextValue = textValue(draft.context);
  const extra: [string, FieldValue][] = [
    [title.id, titleValue],
    ...(context !== undefined && contextValue !== null
      ? [[context.id, contextValue] as [string, FieldValue]]
      : []),
    ...(message !== undefined && draft.message !== null
      ? [
          [message.id, { _tag: "Refs", refs: [draft.message] }] as [
            string,
            FieldValue,
          ],
        ]
      : []),
  ];
  return { ...draft.values, ...Object.fromEntries(extra) };
};

export const withDraftValue = (
  draft: ItemDraft,
  fieldId: string,
  value: FieldValue
): ItemDraft => {
  const { [fieldId]: _removed, ...rest } = draft.values;
  return {
    ...draft,
    values: value._tag === "Empty" ? rest : { ...rest, [fieldId]: value },
  };
};

const GITHUB_PULL = /^https:\/\/github\.com\/[^/]+\/[^/]+\/pull\/(\d+)/;
const GITHUB_BRANCH = /^https:\/\/github\.com\/[^/]+\/[^/]+\/tree\/(.+)$/;

export const pastedGithubLink = (raw: string): GithubLink | null => {
  const url = raw.trim();
  const pull = GITHUB_PULL.exec(url);
  if (pull !== null) {
    return { kind: "pull", url, label: `PR #${pull[1]}` };
  }
  const branch = GITHUB_BRANCH.exec(url);
  return branch === null
    ? null
    : { kind: "branch", url, label: decodeURIComponent(branch[1] ?? "") };
};

export const candidateLink = (candidate: GithubCandidate): GithubLink => ({
  kind: candidate.kind,
  url: candidate.url,
  label:
    candidate.number === null ? candidate.title : `PR #${candidate.number}`,
});

export const messageTitle = (content: RichText) =>
  displayText(content)
    .split("\n")
    .map((line) => line.trim())
    .find((line) => line !== "") ?? "";

const drafts = new Map<string, ItemDraft>();

export const itemDrafts = {
  get: (fileId: string) => drafts.get(fileId) ?? EMPTY_DRAFT,
  keep: (fileId: string, draft: ItemDraft) => {
    drafts.set(fileId, draft);
  },
  drop: (fileId: string) => {
    drafts.delete(fileId);
  },
};

const ListRef = Schema.Struct({
  conversationId: ConversationId,
  fileId: ExternalId,
});
export type ListRef = typeof ListRef.Type;

export const lastList = storedStore(
  "avazal:todo:last-list",
  Schema.NullOr(ListRef),
  null
);

export interface TodoList {
  readonly conversation: Conversation;
  readonly fileId: ExternalId;
  readonly label: string;
}

export const todoLists = (
  conversations: Iterable<Conversation>
): readonly TodoList[] =>
  [...conversations].flatMap((conversation) =>
    conversation.tabs.flatMap((tab) =>
      tab.kind === "list" && tab.fileId !== null
        ? [{ conversation, fileId: tab.fileId, label: tab.label }]
        : []
    )
  );

export const defaultList = (
  lists: readonly TodoList[],
  conversationId: ConversationId,
  last: ListRef | null
) =>
  lists.find((list) => list.conversation.id === conversationId) ??
  lists.find(
    (list) =>
      list.conversation.id === last?.conversationId &&
      list.fileId === last.fileId
  ) ??
  lists[0] ??
  null;
