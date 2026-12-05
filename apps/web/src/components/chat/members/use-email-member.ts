import {
  formatAddress,
  type ParsedAddress,
} from "@avazal/schema/mail/sending/recipient";
import { toast } from "@avazal/ui/components/toast/show-toast";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { createComposeDraft } from "@/mail/api/compose-api";
import { EMPTY_COMPOSE } from "@/mail/compose/compose-saver";
import { composeQuery, refreshMail } from "@/mail/data/mail-queries";
import { patchSearch } from "@/mail/state/mail-navigation";

export function useEmailMember() {
  const navigate = useNavigate();
  const client = useQueryClient();
  const email = useMutation({
    meta: INLINE_ERRORS,
    mutationFn: (address: ParsedAddress) =>
      createComposeDraft({ ...EMPTY_COMPOSE, to: [formatAddress(address)] }),
    onSuccess: (draft) => {
      client.setQueryData(composeQuery(draft.id).queryKey, draft);
      refreshMail(client);
      return navigate({
        to: "/w",
        search: patchSearch({ compose: draft.id })({}),
      });
    },
    onError: (_error, address) =>
      toast.error({
        id: "email-member",
        title: "Couldn't start an email",
        action: { label: "Retry", run: () => email.mutate(address) },
      }),
  });
  return email;
}
