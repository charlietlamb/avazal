import { useAppForm } from "@avazal/ui/hooks/use-app-form";
import { useState } from "react";
import { AuthRequestError } from "@/lib/auth-client";
import { isInviteRole } from "@/settings/invite-form";
import type { MemberActions } from "@/settings/use-members";

const failureMessage = (error: unknown) =>
  error instanceof AuthRequestError
    ? error.message
    : "Couldn't send the invite. Try again.";

export function useInviteForm({
  invite,
  onSent,
}: {
  readonly invite: MemberActions["invite"];
  readonly onSent: () => void;
}) {
  const [failure, setFailure] = useState<string | null>(null);
  const form = useAppForm({
    defaultValues: { email: "", role: "member" },
    onSubmit: async ({ value, formApi }) => {
      setFailure(null);
      try {
        await invite(
          value.email.trim().toLowerCase(),
          isInviteRole(value.role) ? value.role : "member"
        );
        formApi.reset();
        onSent();
      } catch (error) {
        setFailure(failureMessage(error));
      }
    },
  });
  return { failure, form };
}
