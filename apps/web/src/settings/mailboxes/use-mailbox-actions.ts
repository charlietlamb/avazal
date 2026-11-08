import type { MailboxConnection } from "@avazal/schema/mail/settings";
import {
  useMutation,
  useMutationState,
  useQueryClient,
} from "@tanstack/react-query";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { startGmailConnect } from "@/errors/show-error-toast";
import { authClient } from "@/lib/auth/auth-client";
import { unwrap } from "@/lib/auth/auth-result";
import { postReimport } from "@/settings/api/settings-api";
import { mailboxesQuery } from "@/settings/api/settings-queries";
import { refreshWithMail } from "@/settings/mailboxes/refresh-with-mail";

const REIMPORT_KEY = [...mailboxesQuery.queryKey, "reimport"];

export const useReimporting = (): ReadonlySet<string> =>
  new Set(
    useMutationState({
      filters: { mutationKey: REIMPORT_KEY, status: "pending" },
      select: (mutation) => String(mutation.state.variables),
    })
  );

export function useMailboxActions() {
  const queryClient = useQueryClient();
  const refresh = () => refreshWithMail(queryClient, mailboxesQuery.queryKey);
  const disconnect = useMutation({
    meta: INLINE_ERRORS,
    mutationFn: (connection: MailboxConnection) =>
      unwrap(authClient.unlinkAccount(connection)),
    onSuccess: refresh,
  });
  const reimport = useMutation({
    mutationKey: REIMPORT_KEY,
    mutationFn: postReimport,
    onSuccess: refresh,
  });
  return {
    connect: startGmailConnect,
    disconnect: disconnect.mutateAsync,
    reimport: reimport.mutate,
  };
}
