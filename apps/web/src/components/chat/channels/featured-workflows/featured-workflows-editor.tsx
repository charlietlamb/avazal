import type { Conversation } from "@avazal/schema/chat/chat";
import type { FeaturedWorkflow } from "@avazal/schema/chat/featured-workflows";
import { Button } from "@avazal/ui/components/buttons/button";
import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { cn } from "@avazal/ui/lib/utils";
import { FeaturedWorkflowRow } from "@/components/chat/channels/featured-workflows/featured-workflow-row";
import { useFeaturedWorkflowsEditor } from "@/components/chat/channels/featured-workflows/use-featured-workflows-editor";
import { ChatDialog } from "@/components/chat/chat-dialog";
import { SlackPermissionNotice } from "@/components/chat/connect/slack-permission-notice";
import { OperationFailure } from "@/components/chat/feedback/operation-failure";
import { FIELD, FIELD_LABEL } from "@/components/chat/field-styles";

export function FeaturedWorkflowsEditor({
  conversation,
  initial,
  onClose,
}: {
  readonly conversation: Conversation;
  readonly initial: readonly FeaturedWorkflow[];
  readonly onClose: () => void;
}) {
  const editor = useFeaturedWorkflowsEditor({ conversation, initial, onClose });
  const { actions, allowed, save, unresolved, workflows } = editor;
  return (
    <ChatDialog
      onClose={onClose}
      open
      pending={save.isPending}
      title="Featured workflows"
      width="picker"
    >
      <p className="text-ink-subtle text-xs">
        Choose the workflows shown in #{conversation.name}, in the order people
        see them.
      </p>
      <fieldset
        className="contents"
        disabled={!allowed || save.isPending || unresolved}
      >
        <div className="flex max-h-72 flex-col gap-1 overflow-y-auto">
          {workflows.length === 0 ? (
            <p className="py-4 text-center text-ink-subtle text-label">
              No featured workflows
            </p>
          ) : null}
          {workflows.map((item, index) => (
            <FeaturedWorkflowRow
              index={index}
              item={item}
              key={item.id}
              last={index === workflows.length - 1}
              onMove={actions.move}
              onRemove={actions.remove}
            />
          ))}
        </div>
        <div className="flex flex-col gap-1.5">
          <label className={FIELD_LABEL} htmlFor="featured-workflow-link">
            Workflow link
          </label>
          <div className="flex gap-2">
            <input
              className={cn(FIELD, "min-w-0 flex-1")}
              id="featured-workflow-link"
              onChange={(event) => actions.setLink(event.target.value)}
              placeholder="https://slack.com/shortcuts/…"
              value={editor.link}
            />
            <Button
              disabled={!editor.canAdd}
              onClick={actions.add}
              size="mail"
              type="button"
              variant="line"
            >
              Add
            </Button>
          </div>
          <p className="text-ink-subtle text-xs">
            Paste a Slack workflow link. Up to 15 workflows.
          </p>
        </div>
      </fieldset>
      {allowed ? null : (
        <SlackPermissionNotice purpose="manage featured workflows" />
      )}
      {save.isError ? (
        <OperationFailure
          error={save.error}
          onConfirmed={onClose}
          onRejected={editor.onRejected}
          title={
            unresolved
              ? "Refresh to confirm the change"
              : "Could not save workflows"
          }
        />
      ) : null}
      <DialogFooter
        disabled={!(allowed && editor.changed) || unresolved}
        label="Save order"
        onCancel={onClose}
        onConfirm={() => save.mutate()}
        pending={save.isPending}
        pendingLabel="Saving…"
      />
    </ChatDialog>
  );
}
