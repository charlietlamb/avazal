import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { magicLinkMutation } from "@/queries/auth-queries";

export const AFTER_SIGN_IN = "/passkey";

export function useSendMagicLink(callbackURL = AFTER_SIGN_IN) {
  const navigate = useNavigate();
  const send = useMutation({
    ...magicLinkMutation(),
    onSuccess: (_result, { email }) =>
      navigate({
        to: "/sign-in/check-email",
        search: { email, sentAt: new Date().toISOString() },
      }),
  });
  return (email: string) => send.mutateAsync({ email, callbackURL });
}
