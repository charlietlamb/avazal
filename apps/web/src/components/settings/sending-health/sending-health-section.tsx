import { useQuery } from "@tanstack/react-query";
import { SendingHealthProvider } from "@/components/settings/sending-health/sending-health-provider";
import { SendingHealthView } from "@/components/settings/sending-health/sending-health-view";
import { permissionToast } from "@/errors/connect-copy";
import { sendingHealthQuery } from "@/settings/api/settings-queries";
import { useSendingHealthActions } from "@/settings/health/use-sending-health";
import {
  type ConnectFailure,
  useConnectResultToast,
} from "@/settings/mailboxes/use-connect-result-toast";

const postmasterResultToast = ({ error }: ConnectFailure) =>
  permissionToast(error, "postmaster");

export function SendingHealthSection() {
  const query = useQuery(sendingHealthQuery);
  const actions = useSendingHealthActions();
  useConnectResultToast(
    "/_authed/settings/sending-health",
    postmasterResultToast
  );
  return (
    <SendingHealthProvider mutations={actions}>
      <SendingHealthView
        checking={actions.recheck.isPending}
        onRecheck={actions.recheck.mutate}
        query={query}
      />
    </SendingHealthProvider>
  );
}
