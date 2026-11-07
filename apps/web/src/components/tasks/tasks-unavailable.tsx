import type { ConversationId } from "@avazal/schema/chat/ids";
import { SurfaceLinkOut } from "@/components/chat/surfaces/surface-link-out";
import { TableMessage } from "@/components/tasks/messages/table-message";
import { TableFrame } from "@/components/tasks/table/table-frame";

export function TasksUnavailable({ to }: { readonly to: ConversationId }) {
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col p-6">
      <TableFrame>
        <TableMessage
          action={<SurfaceLinkOut to={to} />}
          description="You may not have access to it in Slack."
          title="This list isn't available here"
        />
      </TableFrame>
    </div>
  );
}
