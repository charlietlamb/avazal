import type { TaskRow } from "@avazal/chat/domain/tasks/task-changes";
import type { Member } from "@avazal/schema/chat/chat";
import { type SharedTarget, sharedTarget } from "@avazal/schema/shared/api";
import type { UnfurlContent, UnfurlLine } from "@avazal/schema/slack/links";
import { Array as Arr, Option } from "effect";
import type { SharedHost, SharedPlace } from "../repositories/shared-places";

const TOP_ITEMS = 3;
const OBJECT_PATH = /^\/o\/([^/]+)\/?$/;

type UnfurlTarget = Exclude<SharedTarget, { readonly _tag: "Canvas" }>;

const isUnfurlTarget = (target: SharedTarget): target is UnfurlTarget =>
  target._tag !== "Canvas";

export const targetOf = (url: string) =>
  Option.fromNullable(
    URL.canParse(url) ? OBJECT_PATH.exec(new URL(url).pathname)?.[1] : undefined
  ).pipe(Option.flatMap(sharedTarget), Option.filter(isUnfurlTarget));

const ownerOf = (row: TaskRow, members: readonly Member[]) => {
  const owner = members.find(
    ({ externalId }) => externalId === row.assigneeIds[0]
  );
  return owner === undefined ? {} : { owner: owner.displayName || owner.name };
};

const lineOf = (row: TaskRow, members: readonly Member[]): UnfurlLine => ({
  title: row.title,
  ...ownerOf(row, members),
});

export const contentOf = (
  target: UnfurlTarget,
  place: SharedPlace,
  host: SharedHost,
  rows: readonly TaskRow[],
  members: readonly Member[]
): Option.Option<UnfurlContent> => {
  if (target._tag === "List") {
    const [open, done] = Arr.partition(rows, ({ done: finished }) => finished);
    return Option.some({
      _tag: "List",
      title: place.title,
      conversationName: host.name ?? place.workspaceName,
      open: open.length,
      done: done.length,
      top: open.slice(0, TOP_ITEMS).map((row) => lineOf(row, members)),
    });
  }
  return Option.fromNullable(
    rows.find(({ itemId }) => itemId === target.itemId)
  ).pipe(
    Option.map(
      (row): UnfurlContent => ({
        _tag: "Item",
        title: row.title,
        listTitle: place.title,
        status: row.done ? "Done" : "Open",
        ...ownerOf(row, members),
      })
    )
  );
};
