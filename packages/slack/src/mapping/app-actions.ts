import type { ExternalId } from "@avazal/schema/chat-ids";
import { Either, Schema } from "effect";

export interface AppAction {
  readonly actionId: string;
  readonly actorMemberId: ExternalId;
  readonly blockId: string | null;
  readonly stamp: string;
  readonly value: string | null;
}

type Block = Readonly<Record<string, unknown>>;

export type ResolvedAction =
  | {
      readonly _tag: "Update";
      readonly blocks: readonly Block[];
      readonly text: string;
    }
  | { readonly _tag: "Unsupported"; readonly reason: string };

const decodeBlocks = Schema.decodeUnknownEither(
  Schema.Array(Schema.Record({ key: Schema.String, value: Schema.Unknown }))
);

const RESOLVED: Readonly<Record<string, readonly [string, string]>> = {
  refund: ["Refund approved", "Refund denied"],
  plan: ["Plan change approved", "Plan change denied"],
  limit: ["Limit kept at 2M", "Limit change denied"],
  draft: ["Reply sent", "Draft discarded"],
  deploy: ["Deploy approved", "Deploy rejected"],
};

const POLL_LABELS: Readonly<Record<string, string>> = {
  A: "A · Usage-first",
  B: "B · Seats-first",
  C: "C · Calculator",
};

const COUNT = /\((\d+)\)$/;

const context = (line: string): Block => ({
  type: "context",
  elements: [{ type: "mrkdwn", text: line }],
});

const plain = (text: string) => ({ type: "plain_text", text, emoji: true });

const resolve = (
  blocks: readonly Block[],
  kind: string,
  line: string
): readonly Block[] => [
  ...blocks.filter(
    (block) =>
      !(block.type === "actions" && block.block_id === kind) &&
      block.type !== "context"
  ),
  context(line),
];

const countOf = (element: unknown) => {
  const text =
    typeof element === "object" && element !== null && "text" in element
      ? element.text
      : undefined;
  const label =
    typeof text === "object" && text !== null && "text" in text
      ? text.text
      : undefined;
  return typeof label === "string" ? Number(COUNT.exec(label)?.[1] ?? 0) : 0;
};

const vote = (blocks: readonly Block[], choice: string): readonly Block[] =>
  blocks.map((block) => {
    const elements: unknown = block.elements;
    if (block.block_id !== "poll" || !Array.isArray(elements)) {
      return block;
    }
    const counts = new Map(
      Object.keys(POLL_LABELS).map(
        (key, index) => [key, countOf(elements[index])] as const
      )
    );
    counts.set(choice, (counts.get(choice) ?? 0) + 1);
    return {
      ...block,
      elements: Object.entries(POLL_LABELS).map(([key, label]) => ({
        type: "button",
        text: plain(`${label} (${counts.get(key) ?? 0})`),
        action_id: `vote_${key}`,
        value: key,
      })),
    };
  });

const update = (blocks: readonly Block[], text: string): ResolvedAction => ({
  _tag: "Update",
  blocks,
  text,
});

const unsupported = (reason: string): ResolvedAction => ({
  _tag: "Unsupported",
  reason,
});

export const resolveAppAction = (
  payload: unknown,
  action: AppAction
): ResolvedAction => {
  const decoded = decodeBlocks(payload);
  if (Either.isLeft(decoded)) {
    return unsupported("this message has no actions");
  }
  const blocks = decoded.right;
  const kind = action.value ?? "";
  const who = `<@${action.actorMemberId}>`;
  const signed = (icon: string, label: string) =>
    `${icon} ${label} by ${who} · ${action.stamp}`;
  if (action.actionId === "approve" || action.actionId === "deny") {
    const [approved, denied] = RESOLVED[kind] ?? ["Approved", "Denied"];
    const label = action.actionId === "approve" ? approved : denied;
    const icon = action.actionId === "approve" ? ":white_check_mark:" : ":x:";
    return update(resolve(blocks, kind, signed(icon, label)), label);
  }
  if (action.actionId === "limit_select" && action.value !== null) {
    const label = `Limit raised to ${action.value}`;
    return update(
      resolve(blocks, "limit", signed(":white_check_mark:", label)),
      label
    );
  }
  if (action.actionId.startsWith("vote_") && action.value !== null) {
    return update(vote(blocks, action.value), "Poll");
  }
  return unsupported("this action opens a dialog in the app");
};
