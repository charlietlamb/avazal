import type { Conversation } from "@avazal/schema/chat/chat";
import type { FeaturedWorkflow } from "@avazal/schema/chat/featured-workflows";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { writeFeaturedWorkflows } from "@/chat/api/featured-workflows-api";
import { useOperationOutcome } from "@/chat/data/use-operation-outcome";
import { workflowTriggerFromLink } from "@/chat/featured-workflow-link";
import { featuredWorkflowsKey } from "@/components/chat/channels/featured-workflows/featured-workflows-key";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

const MAX_WORKFLOWS = 15;

const moved = (
  workflows: readonly FeaturedWorkflow[],
  index: number,
  delta: number
) => {
  const item = workflows[index];
  const target = index + delta;
  if (!item || target < 0 || target >= workflows.length) {
    return workflows;
  }
  const next = workflows.filter((_, position) => position !== index);
  next.splice(target, 0, item);
  return next;
};

export function useFeaturedWorkflowsEditor({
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
    mutationKey: featuredWorkflowsKey(conversation),
    mutationFn: () =>
      writeFeaturedWorkflows(conversation.id, {
        _tag: "Set",
        triggerIds: workflows.map((item) => item.id),
        expectedTriggerIds: expected,
      }),
    retry: false,
    onSuccess: (result) => {
      client.setQueryData(featuredWorkflowsKey(conversation), result);
      onClose();
    },
  });
  const { unresolved, onRejected } = useOperationOutcome(save.error);
  const trigger = workflowTriggerFromLink(link);
  const canAdd =
    trigger !== null &&
    !workflows.some((item) => item.id === trigger) &&
    workflows.length < MAX_WORKFLOWS;
  return {
    allowed: operations?.featuredWorkflows._tag === "Available",
    canAdd,
    changed:
      workflows.length !== initial.length ||
      workflows.some((item, index) => item.id !== initial[index]?.id),
    link,
    onRejected,
    save,
    unresolved,
    workflows,
    actions: {
      add: () => {
        if (trigger !== null && canAdd) {
          setWorkflows((current) => [
            ...current,
            { id: trigger, title: "New workflow" },
          ]);
          setLink("");
        }
      },
      move: (index: number, delta: number) =>
        setWorkflows((current) => moved(current, index, delta)),
      remove: (id: FeaturedWorkflow["id"]) =>
        setWorkflows((current) => current.filter((entry) => entry.id !== id)),
      setLink,
    },
  };
}
