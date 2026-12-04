import type { Trigger } from "@avazal/schema/ambient/triggers/trigger";
import type { PublicTrigger } from "@avazal/schema/public/triggers";
import { WORKSPACE_PATHS } from "@avazal/schema/public/workspace-path";
import { objectUrl } from "@avazal/schema/refs/parsers/avazal";

export const publicTrigger = (trigger: Trigger): PublicTrigger => ({
  ...trigger,
  url: new URL(
    `${WORKSPACE_PATHS.triggers}/${trigger.id}`,
    objectUrl("chcv_app")
  ).href,
  source: "avazal",
});
