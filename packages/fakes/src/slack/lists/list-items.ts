import type {
  FakeList,
  FakeListInput,
  FakeListItem,
} from "../workspace/surfaces";
import {
  nextSequence,
  nextTs,
  type SlackMessageJson,
  type WorkspaceState,
} from "../workspace/workspace-state";
import { customViewId } from "./list-views";

/* Real Slack returned items 472, 475, 471, 470, 474, 473 for positions 470–475. */
const API_ORDER = [2, 5, 1, 0, 4, 3];

export const inApiOrder = <A>(items: readonly A[]): A[] => {
  const ordered: A[] = [];
  for (let start = 0; start < items.length; start += API_ORDER.length) {
    for (const offset of API_ORDER) {
      const item = items[start + offset];
      if (item !== undefined) {
        ordered.push(item);
      }
    }
  }
  return ordered;
};

export const listItemJson = (list: FakeList, item: FakeListItem) => ({
  id: item.id,
  list_id: list.id,
  created_by: list.creator,
  ...(item.updated === undefined ? {} : { updated_timestamp: item.updated }),
  position: item.position,
  view_positions: item.viewPositions,
  fields: [...item.fields].map(([columnId, field]) => ({
    ...field,
    column_id: columnId,
  })),
});

const repliesOf = (
  workspace: WorkspaceState,
  now: number,
  rootTs: string,
  comments: NonNullable<FakeListInput["items"][number]["comments"]>
): SlackMessageJson[] =>
  comments.map((comment) => ({
    type: "message",
    user: comment.user,
    text: comment.text,
    ts: nextTs(workspace, now),
    thread_ts: rootTs,
    parent_user_id: "USLACKBOT",
  }));

export const seedListItems = (
  workspace: WorkspaceState,
  now: number,
  listId: string,
  input: FakeListInput
) => {
  const base = Math.floor(now / 1000);
  const last = input.items.length - 1;
  return new Map(
    input.items.map((item, index): [string, FakeListItem] => {
      const id = `Rec0${String(nextSequence(workspace)).padStart(6, "0")}`;
      const rootTs =
        item.comments === undefined ? undefined : nextTs(workspace, now);
      return [
        id,
        {
          id,
          fields: new Map(Object.entries(item.fields)),
          position: String(base + index),
          updated: undefined,
          viewPositions: {
            [customViewId(listId)]: String(base + last - index),
          },
          comments:
            rootTs === undefined || item.comments === undefined
              ? undefined
              : {
                  rootTs,
                  replies: repliesOf(workspace, now, rootTs, item.comments),
                },
        },
      ];
    })
  );
};
