import type { SlackView } from "../../view";
import type { FullSyncSwitch } from "./full-sync-switch";

const NO_TOKEN = Promise.resolve(null);

export const gateFullSync = (
  view: SlackView,
  fullSync: Pick<FullSyncSwitch, "offTeam">
): SlackView => ({
  ...view,
  token: (teamId) => (fullSync.offTeam(teamId) ? NO_TOKEN : view.token(teamId)),
  refresh: (teamId) =>
    fullSync.offTeam(teamId) ? NO_TOKEN : view.refresh(teamId),
});
