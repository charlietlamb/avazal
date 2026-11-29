import { useAppForm } from "@avazal/ui/hooks/form/use-app-form";
import { useLocation } from "@tanstack/react-router";
import { useSendAccessRequest } from "@/components/auth/request-access/access-request-queries";
import { referralOf } from "@/components/auth/request-access/request-stage";

export function useRequestAccessForm({
  email,
  onSent,
  source,
}: {
  readonly email: string;
  readonly onSent: () => void;
  readonly source?: string;
}) {
  const search = useLocation({ select: (location) => location.searchStr });
  const send = useSendAccessRequest();
  const form = useAppForm({
    defaultValues: { email },
    onSubmit: ({ value }) =>
      send
        .mutateAsync({
          email: value.email.trim(),
          ...referralOf(search),
          ...(source === undefined ? {} : { sourceObjectId: source }),
        })
        .then(onSent)
        .catch(() => undefined),
  });
  return { failed: send.isError, form };
}
