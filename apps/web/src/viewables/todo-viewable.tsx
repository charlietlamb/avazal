import type { Conversation } from "@avazal/schema/chat/chat";
import { usePaneScope } from "@avazal/ui/lib/state/pane-scope";
import type { TaskItem } from "@/chat/surfaces/task-item";
import { TaskItemPage, TaskItemPane } from "@/panes/lazy-panes";

export function TodoViewable({
  conversation,
  item,
}: {
  readonly conversation: Conversation;
  readonly item: TaskItem;
}) {
  const { inPane } = usePaneScope();
  const Surface = inPane ? TaskItemPane : TaskItemPage;
  return <Surface conversation={conversation} item={item} pinned />;
}
