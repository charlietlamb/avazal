import type { BlockProps } from "@/components/chat/blocks/block-props";
import { TaskRow } from "@/components/chat/blocks/task-row";
export function TaskBlock({ block }: BlockProps<"task">) {
  return <TaskRow task={block.task} />;
}
