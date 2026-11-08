import type { Conversation } from "@avazal/schema/chat/chat";
import { Button } from "@avazal/ui/components/buttons/button";
import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
import { useQuery } from "@tanstack/react-query";
import { fetchFeaturedWorkflows } from "@/chat/api/featured-workflows-api";
import { failureReason } from "@/chat/composer/sending/send-failure";
import { FeaturedWorkflowsEditor } from "@/components/chat/channels/featured-workflows/featured-workflows-editor";
import { featuredWorkflowsKey } from "@/components/chat/channels/featured-workflows/featured-workflows-key";
import { ChatDialog } from "@/components/chat/chat-dialog";

export function FeaturedWorkflowsDialog({
  conversation,
  onClose,
}: {
  readonly conversation: Conversation;
  readonly onClose: () => void;
}) {
  const query = useQuery({
    queryKey: featuredWorkflowsKey(conversation),
    queryFn: () => fetchFeaturedWorkflows(conversation.id),
  });
  if (query.isSuccess) {
    return (
      <FeaturedWorkflowsEditor
        conversation={conversation}
        initial={query.data.workflows}
        onClose={onClose}
      />
    );
  }
  return (
    <ChatDialog
      onClose={onClose}
      open
      title="Featured workflows"
      width="picker"
    >
      {query.isError ? (
        <DialogFrame.Failure
          reason={failureReason(query.error, "Slack")}
          title="Could not load workflows"
        />
      ) : (
        <p className="text-ink-subtle text-label">Loading workflows…</p>
      )}
      {query.isError ? (
        <Button
          onClick={() => {
            query.refetch().catch(() => undefined);
          }}
          size="mail"
          variant="line"
        >
          Try again
        </Button>
      ) : null}
    </ChatDialog>
  );
}
