import type { ConversationId } from "@avazal/schema/chat-ids";
import { SurfaceLinkOut } from "@/components/chat/surfaces/surface-link-out";
import { AlertGlyph } from "@/components/tasks/sheet-icons";
import { TasksEmpty } from "@/components/tasks/tasks-empty";

export function TasksUnavailable({ to }: { readonly to: ConversationId }) {
  return (
    <TasksEmpty
      action={<SurfaceLinkOut to={to} />}
      description="This list can't be read from Avazal yet."
      icon={<AlertGlyph />}
      title="Lists aren't available here"
    />
  );
}
