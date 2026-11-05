import type { ConversationId } from "@avazal/schema/chat-ids";
import { EmptyState } from "@avazal/ui/components/empty-state";
import { SurfaceLinkOut } from "@/components/chat/surfaces/surface-link-out";

export function TasksUnavailable({ to }: { readonly to: ConversationId }) {
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col px-6 pt-6 pb-6">
      <div
        className="relative inset-ring inset-ring-border overflow-clip rounded-lg"
        data-design="todo-scroll"
      >
        <EmptyState className="w-full" data-design="todo-empty" variant="table">
          <EmptyState.Title>This list isn't available here</EmptyState.Title>
          <EmptyState.Description>
            You may not have access to it in Slack.
          </EmptyState.Description>
          <EmptyState.Actions>
            <SurfaceLinkOut to={to} />
          </EmptyState.Actions>
        </EmptyState>
      </div>
    </div>
  );
}
