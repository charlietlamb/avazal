import type { Trigger } from "@avazal/schema/ambient/triggers/trigger";
import type { PublicTrigger } from "@avazal/schema/public/triggers";
import { objectUrl } from "@avazal/schema/refs/parsers/avazal";

const SETTINGS_PATH = "/w/settings/triggers";

export const publicTrigger = (trigger: Trigger): PublicTrigger => ({
  ...trigger,
  url: new URL(`${SETTINGS_PATH}/${trigger.id}`, objectUrl("chcv_app")).href,
  source: "avazal",
});
