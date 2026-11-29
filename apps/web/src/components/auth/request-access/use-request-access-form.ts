import { useAppForm } from "@avazal/ui/hooks/form/use-app-form";
import { useLocation } from "@tanstack/react-router";
import { useSendAccessRequest } from "@/components/auth/request-access/access-request-queries";
import { referralOf } from "@/components/auth/request-access/request-stage";

export function useRequestAccessForm({
  email,
  onSent,
}: {
  readonly email: string;
  readonly onSent: () => void;
}) {
  const search = useLocation({ select: (location) => location.searchStr });
  const send = useSendAccessRequest();
  const form = useAppForm({
    defaultValues: { email },
    onSubmit: ({ value }) =>
      send
        .mutateAsync({ email: value.email.trim(), ...referralOf(search) })
        .then(onSent)
        .catch(() => undefined),
  });
  return { failed: send.isError, form };
}
