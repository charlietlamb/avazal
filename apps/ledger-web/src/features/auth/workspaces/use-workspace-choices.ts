import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import type { Invitation, Organization } from "@/api/contract/auth";
import {
  acceptInvitationMutation,
  invitationsOptions,
  joinableOptions,
  joinWorkspaceMutation,
} from "@/queries/auth-queries";

export interface WorkspaceChoices {
  readonly accept: (invitationId: string) => void;
  readonly invitations: readonly Invitation[];
  readonly join: (organizationId: string) => void;
  readonly joinable: readonly Organization[];
  readonly pending: boolean;
}

export function useWorkspaceChoices(): WorkspaceChoices {
  const { data: joinable } = useSuspenseQuery(joinableOptions());
  const { data: invitations } = useSuspenseQuery(invitationsOptions());
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const enter = async () => {
    await queryClient.invalidateQueries({ queryKey: ["auth"] });
    await navigate({ to: "/log" });
  };
  const join = useMutation({ ...joinWorkspaceMutation(), onSuccess: enter });
  const accept = useMutation({
    ...acceptInvitationMutation(),
    onSuccess: enter,
  });
  const joinableIds = new Set(
    joinable.items.map((organization) => organization.id)
  );

  return {
    joinable: joinable.items,
    invitations: invitations.filter(
      (invitation) => !joinableIds.has(invitation.organizationId)
    ),
    join: join.mutate,
    accept: accept.mutate,
    pending: join.isPending || accept.isPending,
  };
}
