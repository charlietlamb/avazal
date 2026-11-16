import {
  formatAddress,
  type ParsedAddress,
} from "@avazal/schema/mail/sending/recipient";
import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { showChatFailure } from "@/components/chat/feedback/chat-toasts";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { createComposeDraft } from "@/mail/api/compose-api";
import { EMPTY_COMPOSE } from "@/mail/compose/compose-saver";
import { patchSearch } from "@/mail/state/mail-navigation";

export function useEmailMember() {
  const navigate = useNavigate();
  const email = useMutation({
    meta: INLINE_ERRORS,
    mutationFn: (address: ParsedAddress) =>
      createComposeDraft({ ...EMPTY_COMPOSE, to: [formatAddress(address)] }),
    onSuccess: (draft) =>
      navigate({ to: "/", search: patchSearch({ compose: draft.id })({}) }),
    onError: (_error, address) =>
      showChatFailure("email-member", "Couldn't start an email", "", () =>
        email.mutate(address)
      ),
  });
  return email;
}
