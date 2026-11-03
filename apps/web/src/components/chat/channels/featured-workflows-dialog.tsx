import type { Conversation } from "@avazal/schema/chat";
import type { FeaturedWorkflow } from "@avazal/schema/chat-featured-workflows";
import { Button } from "@avazal/ui/components/button";
import { DialogFrame } from "@avazal/ui/components/dialog-frame";
import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { cn } from "@avazal/ui/lib/utils";
import { ArrowDownIcon, ArrowUpIcon, XIcon } from "@phosphor-icons/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { workspaceKey } from "@/chat/chat-queries";
import { failureReason } from "@/chat/composer/send-failure";
import {
  fetchFeaturedWorkflows,
  workflowTriggerFromLink,
  writeFeaturedWorkflows,
} from "@/chat/featured-workflows-api";
import { useOperationOutcome } from "@/chat/use-operation-outcome";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ChatDialog } from "@/components/chat/chat-dialog";
import { OperationFailure } from "@/components/chat/operation-failure";
import { startChatConnect } from "@/errors/show-error-toast";
import { FIELD, FIELD_LABEL } from "./field-styles";

const key = (conversation: Conversation) =>
  [
    ...workspaceKey(conversation.workspaceId),
    "featured-workflows",
    conversation.id,
  ] as const;

export function FeaturedWorkflowsDialog({
  conversation,
  onClose,
}: {
  readonly conversation: Conversation;
  readonly onClose: () => void;
}) {
  const query = useQuery({
    queryKey: key(conversation),
    queryFn: () => fetchFeaturedWorkflows(conversation.id),
  });
  if (query.isSuccess) {
    return (
      <WorkflowEditor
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

function WorkflowEditor({
  conversation,
  initial,
  onClose,
}: {
  readonly conversation: Conversation;
  readonly initial: readonly FeaturedWorkflow[];
  readonly onClose: () => void;
}) {
  const [expected] = useState(() => initial.map((item) => item.id));
  const [workflows, setWorkflows] = useState(initial);
  const [link, setLink] = useState("");
  const { operations } = useChatDirectory();
  const client = useQueryClient();
  const save = useMutation({
    mutationFn: () =>
      writeFeaturedWorkflows(conversation.id, {
        _tag: "Set",
        triggerIds: workflows.map((item) => item.id),
        expectedTriggerIds: expected,
      }),
    retry: false,
    onSuccess: (result) => {
      client.setQueryData(key(conversation), result);
      onClose();
    },
  });
  const { unresolved, onRejected } = useOperationOutcome(save.error);
  const allowed = operations?.featuredWorkflows._tag === "Available";
  const trigger = workflowTriggerFromLink(link);
  const canAdd =
    trigger !== null &&
    !workflows.some((item) => item.id === trigger) &&
    workflows.length < 15;
  const changed =
    workflows.length !== initial.length ||
    workflows.some((item, index) => item.id !== initial[index]?.id);
  const move = (index: number, delta: number) =>
    setWorkflows((current) => {
      const next = [...current];
      const item = next[index];
      if (!item || index + delta < 0 || index + delta >= next.length) {
        return current;
      }
      next.splice(index, 1);
      next.splice(index + delta, 0, item);
      return next;
    });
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
            <div
              className="flex h-10 items-center gap-2 rounded-item border border-border px-2"
              key={item.id}
            >
              <span className="w-4 text-ink-subtle text-xs">{index + 1}</span>
              <span className="min-w-0 flex-1 truncate text-ink text-label">
                {item.title || "Workflow"}
              </span>
              <button
                aria-label={`Move ${item.title || "workflow"} up`}
                className="rounded-item p-1 text-icon hover:bg-menu-selected disabled:opacity-40"
                disabled={index === 0}
                onClick={() => move(index, -1)}
                type="button"
              >
                <ArrowUpIcon size={14} />
              </button>
              <button
                aria-label={`Move ${item.title || "workflow"} down`}
                className="rounded-item p-1 text-icon hover:bg-menu-selected disabled:opacity-40"
                disabled={index === workflows.length - 1}
                onClick={() => move(index, 1)}
                type="button"
              >
                <ArrowDownIcon size={14} />
              </button>
              <button
                aria-label={`Remove ${item.title || "workflow"}`}
                className="rounded-item p-1 text-icon hover:bg-menu-selected"
                onClick={() =>
                  setWorkflows((current) =>
                    current.filter((entry) => entry.id !== item.id)
                  )
                }
                type="button"
              >
                <XIcon size={14} />
              </button>
            </div>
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
              onChange={(event) => setLink(event.target.value)}
              placeholder="https://slack.com/shortcuts/…"
              value={link}
            />
            <Button
              disabled={!canAdd}
              onClick={() => {
                if (trigger && canAdd) {
                  setWorkflows((current) => [
                    ...current,
                    { id: trigger, title: "New workflow" },
                  ]);
                  setLink("");
                }
              }}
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
        <div className="flex flex-col items-start gap-2">
          <p className="text-ink-subtle text-xs">
            Reconnect Slack with permission to manage featured workflows.
          </p>
          <Button
            onClick={() => startChatConnect("slack")}
            size="mail"
            type="button"
            variant="line"
          >
            Reconnect Slack
          </Button>
        </div>
      )}
      {save.isError ? (
        <OperationFailure
          error={save.error}
          onConfirmed={onClose}
          onRejected={onRejected}
          title={
            unresolved
              ? "Refresh to confirm the change"
              : "Could not save workflows"
          }
        />
      ) : null}
      <DialogFooter
        disabled={!(allowed && changed) || unresolved}
        label="Save order"
        onCancel={onClose}
        onConfirm={() => save.mutate()}
        pending={save.isPending}
        pendingLabel="Saving…"
      />
    </ChatDialog>
  );
}
