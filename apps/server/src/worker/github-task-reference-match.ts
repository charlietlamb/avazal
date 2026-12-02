import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { WorkItemId } from "@avazal/schema/tasks/work";
import { Effect, Option, Schema } from "effect";

type TaskReference =
  | { readonly _tag: "Key"; readonly key: string }
  | {
      readonly _tag: "TaskUrl";
      readonly workspace: string | null;
      readonly conversationId: ConversationId;
      readonly fileId: ExternalId;
      readonly itemId: ExternalId;
    };

const referenceTokens =
  /(?:[a-zA-Z][a-zA-Z\d+.-]*:\/\/|\/\/|www\.)[^\s<>()`"']+|(?<![\p{L}\p{N}\p{M}_/-])WORK-[1-9]\d*(?![\p{L}\p{N}\p{M}_/-])/gu;
const keyStart = /^WORK-/;
const sentenceEnd = /[.,;!]+$/;
const taskOrigins = new Set([
  "https://avazal.com",
  "https://www.avazal.com",
  "https://app.avazal.com",
]);
const taskParams = new Set(["workspace", "conversation", "panel", "item"]);
const decodeConversation = Schema.decodeUnknownOption(ConversationId);
const decodeExternal = Schema.decodeUnknownOption(ExternalId);

const parseTaskReference = (
  token: string
): TaskReference | null | undefined => {
  if (keyStart.test(token)) {
    return { _tag: "Key", key: token };
  }
  const raw = token.replace(sentenceEnd, "");
  if (!URL.canParse(raw)) {
    return;
  }
  const url = new URL(raw);
  if (
    !taskOrigins.has(url.origin) ||
    url.pathname !== "/chat" ||
    !url.searchParams.has("item")
  ) {
    return;
  }
  const params = url.searchParams;
  if (
    !raw.startsWith(`${url.origin}/chat?`) ||
    url.username ||
    url.password ||
    url.hash ||
    [...params.keys()].some(
      (name) => !taskParams.has(name) || params.getAll(name).length !== 1
    )
  ) {
    return null;
  }
  const [file, item, ...rest] = (params.get("item") ?? "").split(":");
  const conversationId = decodeConversation(params.get("conversation"));
  const fileId = decodeExternal(file);
  const itemId = decodeExternal(item);
  if (
    Option.isNone(conversationId) ||
    Option.isNone(fileId) ||
    Option.isNone(itemId) ||
    rest.length > 0 ||
    params.get("panel") !== `list:${fileId.value}` ||
    params.get("workspace") === ""
  ) {
    return null;
  }
  return {
    _tag: "TaskUrl",
    workspace: params.get("workspace"),
    conversationId: conversationId.value,
    fileId: fileId.value,
    itemId: itemId.value,
  };
};

const abstain = { _tag: "Abstain" } as const;

export const matchGithubTaskReferences = <R>(
  text: { readonly title?: string; readonly body?: string },
  resolveAuthorizedWorkspaceReference: (
    reference: TaskReference
  ) => Effect.Effect<Option.Option<WorkItemId>, never, R>
) =>
  Effect.gen(function* () {
    let target: WorkItemId | undefined;
    const prose = [text.title ?? "", text.body ?? ""].join("\n");
    const tokens = new Set(
      Array.from(prose.matchAll(referenceTokens), ([token]) => token)
    );
    for (const token of tokens) {
      const reference = parseTaskReference(token);
      if (reference === undefined) {
        continue;
      }
      if (reference === null) {
        return abstain;
      }
      const item = yield* resolveAuthorizedWorkspaceReference(reference);
      if (
        Option.isNone(item) ||
        (target !== undefined && target !== item.value)
      ) {
        return abstain;
      }
      target = item.value;
    }
    return target === undefined
      ? abstain
      : ({ _tag: "Matched", workItemId: target } as const);
  });
