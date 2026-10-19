import type { MailboxConnection } from "@avazal/schema/mail-settings";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { authClient, connectGmail, unwrap } from "@/lib/auth-client";
import { refreshMail } from "@/mail/mail-queries";
import { mailboxesQuery } from "@/settings/settings-queries";

const SETTINGS_PATH = "/settings/mailboxes";
const CONNECT_FAILED = "Gmail could not be connected. Try again.";

export function useMailboxActions() {
  const queryClient = useQueryClient();
  const [connectError, setConnectError] = useState<string | null>(null);
  const connect = async () => {
    setConnectError(null);
    const result = await connectGmail(SETTINGS_PATH).catch(() => null);
    if (!result || result.error) {
      setConnectError(CONNECT_FAILED);
    }
  };
  const disconnect = async (connection: MailboxConnection) => {
    await unwrap(authClient.unlinkAccount(connection));
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: mailboxesQuery.queryKey }),
      refreshMail(queryClient),
    ]);
  };
  return { connect, connectError, disconnect };
}
