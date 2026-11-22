import type { Conversation } from "@avazal/schema/chat/chat";
import { useIsMutating, useQuery } from "@tanstack/react-query";
import { fetchFeaturedWorkflows } from "@/chat/api/featured-workflows-api";
import { FeaturedWorkflowsEditor } from "@/components/chat/channels/featured-workflows/featured-workflows-editor";
import { featuredWorkflowsKey } from "@/components/chat/channels/featured-workflows/featured-workflows-key";
import { FeaturedWorkflowsStatus } from "@/components/chat/channels/featured-workflows/featured-workflows-status";
import { ChatDialog } from "@/components/chat/chat-dialog";

export function FeaturedWorkflowsDialog({
  conversation,
  onClose,
}: {
  readonly conversation: Conversation;
  readonly onClose: () => void;
}) {
  const key = featuredWorkflowsKey(conversation);
  const query = useQuery({
    queryKey: key,
    queryFn: () => fetchFeaturedWorkflows(conversation.id),
  });
  const saving = useIsMutating({ mutationKey: key }) > 0;
  return (
    <ChatDialog
      onClose={onClose}
      pending={saving}
      title="Featured workflows"
      width="picker"
    >
      {query.isSuccess ? (
        <FeaturedWorkflowsEditor
          conversation={conversation}
          initial={query.data.workflows}
          onClose={onClose}
        />
      ) : (
        <FeaturedWorkflowsStatus
          error={query.error}
          onRetry={() => {
            query.refetch().catch(() => undefined);
          }}
        />
      )}
    </ChatDialog>
  );
}
