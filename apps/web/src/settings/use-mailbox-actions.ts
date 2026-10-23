import type { MailboxConnection } from "@avazal/schema/mail-settings";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { startGmailConnect } from "@/errors/show-error-toast";
import { authClient, unwrap } from "@/lib/auth-client";
import { refreshMail } from "@/mail/mail-queries";
import { postReimport } from "@/settings/settings-api";
import { mailboxesQuery } from "@/settings/settings-queries";

export function useMailboxActions() {
  const queryClient = useQueryClient();
  const disconnect = useMutation({
    mutationFn: (connection: MailboxConnection) =>
      unwrap(authClient.unlinkAccount(connection)),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: mailboxesQuery.queryKey }),
        refreshMail(queryClient),
      ]),
  });
  const reimport = useMutation({
    mutationFn: postReimport,
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: mailboxesQuery.queryKey }),
        refreshMail(queryClient),
      ]),
  });
  return {
    connect: startGmailConnect,
    disconnect: disconnect.mutateAsync,
    reimport: reimport.mutateAsync,
  };
}
