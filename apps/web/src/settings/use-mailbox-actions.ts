import type { MailboxConnection } from "@avazal/schema/mail-settings";
import {
  useMutation,
  useMutationState,
  useQueryClient,
} from "@tanstack/react-query";
import { startGmailConnect } from "@/errors/show-error-toast";
import { authClient, unwrap } from "@/lib/auth-client";
import { refreshWithMail } from "@/settings/refresh-with-mail";
import { postReimport } from "@/settings/settings-api";
import { mailboxesQuery } from "@/settings/settings-queries";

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
