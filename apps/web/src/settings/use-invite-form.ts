import { useAppForm } from "@avazal/ui/hooks/use-app-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { authClient } from "@/lib/auth-client";
import { AuthRequestError, unwrap } from "@/lib/auth-result";
import { isInviteRole } from "@/settings/invite-form";
import type { InviteRole } from "@/settings/member-access";
import { fullOrganizationQuery } from "@/settings/settings-queries";

const failureMessage = (error: unknown) =>
  error instanceof AuthRequestError
    ? error.message
    : "Couldn't send the invite. Try again.";

export function useInviteForm({ onSent }: { readonly onSent: () => void }) {
  const queryClient = useQueryClient();
  const invite = useMutation({
    mutationFn: ({ email, role }: { email: string; role: InviteRole }) =>
      unwrap(authClient.organization.inviteMember({ email, role })),
    meta: INLINE_ERRORS,
    onSettled: () =>
      queryClient.invalidateQueries({
        queryKey: fullOrganizationQuery.queryKey,
      }),
  });
  const form = useAppForm({
    defaultValues: { email: "", role: "member" },
    onSubmit: ({ value, formApi }) =>
      invite
        .mutateAsync({
          email: value.email.trim().toLowerCase(),
          role: isInviteRole(value.role) ? value.role : "member",
        })
        .then(() => {
          formApi.reset();
          onSent();
        })
        .catch(() => undefined),
  });
  return {
    failure: invite.isError ? failureMessage(invite.error) : null,
    form,
  };
}
