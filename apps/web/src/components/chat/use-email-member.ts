import {
  formatAddress,
  type ParsedAddress,
} from "@avazal/schema/mail/sending/recipient";
import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { showChatFailure } from "@/components/chat/chat-toasts";
import { createComposeDraft } from "@/mail/compose-api";
import { EMPTY_COMPOSE } from "@/mail/compose-saver";
import { patchSearch } from "@/mail/mail-navigation";

export function useEmailMember() {
  const navigate = useNavigate();
  const email = useMutation({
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
