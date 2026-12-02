import {
  CreateListColumn,
  DeleteListColumn,
  RenameListColumn,
} from "@avazal/schema/desktop/slack/slack-list-requests";
import { askDesktopSlack } from "@/lib/desktop/ask-slack";
import { SLACK_FIELDS_DESKTOP_ONLY } from "@/tasks/fields/todo-fields";

type Input<R extends abstract new (...args: never) => unknown> =
  ConstructorParameters<R>[0];

export const createSlackColumn = (input: Input<typeof CreateListColumn>) =>
  askDesktopSlack(new CreateListColumn(input), SLACK_FIELDS_DESKTOP_ONLY);

export const renameSlackColumn = (input: Input<typeof RenameListColumn>) =>
  askDesktopSlack(new RenameListColumn(input), SLACK_FIELDS_DESKTOP_ONLY);

export const deleteSlackColumn = (input: Input<typeof DeleteListColumn>) =>
  askDesktopSlack(new DeleteListColumn(input), SLACK_FIELDS_DESKTOP_ONLY);
