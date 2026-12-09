import type { UsergroupCommand } from "@avazal/schema/chat/usergroups";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Data } from "effect";
import { useOperationOutcome } from "@/chat/data/use-operation-outcome";
import { useDirectoryBackend } from "@/chat/directory/directory-backend";
import { usergroupsQuery } from "@/chat/directory/directory-queries";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

class UsergroupWriteNotAllowed extends Data.TaggedError(
  "UsergroupWriteNotAllowed"
)<{
  readonly message: string;
}> {}

export function useGroupWrite(onSaved: () => void) {
  const backend = useDirectoryBackend();
  const { workspaceId, operations } = useChatDirectory();
  const queryClient = useQueryClient();
  const allowed = operations?.usergroups._tag === "Available";
  const save = useMutation({
    mutationFn: (command: UsergroupCommand) => {
      if (!(workspaceId && allowed)) {
        throw new UsergroupWriteNotAllowed({
          message: "Reconnect Slack with permission to manage user groups.",
        });
      }
      return backend.writeUsergroup(workspaceId, command);
    },
    retry: false,
    onSuccess: onSaved,
    onSettled: () =>
      queryClient.invalidateQueries({
        queryKey: usergroupsQuery(backend, workspaceId).queryKey,
      }),
  });
  const { failure, unresolved, onRejected } = useOperationOutcome(save.error);
  const errorTitle =
    failure?._tag === "Unsynced"
      ? "Saved in Slack. Refresh to confirm."
      : "Could not confirm this change";
  return { save, allowed, unresolved, errorTitle, onRejected };
}
