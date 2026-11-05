import { useQuery } from "@tanstack/react-query";
import { SendingHealthProvider } from "@/components/settings/sending-health/sending-health-provider";
import { SendingHealthView } from "@/components/settings/sending-health/sending-health-view";
import { permissionToast } from "@/errors/connect-copy";
import { sendingHealthQuery } from "@/settings/settings-queries";
import {
  type ConnectFailure,
  useConnectResultToast,
} from "@/settings/use-connect-result-toast";
import { useSendingHealthActions } from "@/settings/use-sending-health";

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
