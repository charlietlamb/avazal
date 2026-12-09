import { useQuery } from "@tanstack/react-query";
import { inboxSettingsOptions } from "@/ledger/queries/inbox-queries";

export const NEW_INBOX_MAIL = "New inbox mail";

export const IN_AVAZAL_LABEL = "In Avazal";

export function useGmailDelivery(selected: boolean, existingDm: boolean) {
  const slack = useQuery({
    ...inboxSettingsOptions(),
    enabled: selected && !existingDm,
  });
  if (!selected) {
    return "none";
  }
  if (existingDm) {
    return "dm";
  }
  if (slack.isPending) {
    return "pending";
  }
  return slack.data?.slackConnected === true ? "dm" : "blocked";
}
