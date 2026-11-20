import { WorkspaceFeatures } from "@avazal/schema/workspace-features";
import { queryOptions } from "@tanstack/react-query";
import { polled } from "@/data/policy";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { requestJson } from "@/lib/network/api";

const FIVE_MINUTES = 5 * 60_000;

export const workspaceFeaturesQuery = queryOptions({
  queryKey: ["workspace", "features"],
  queryFn: ({ signal }) =>
    requestJson(WorkspaceFeatures, "/v1/features", { signal }),
  ...polled(FIVE_MINUTES),
  meta: INLINE_ERRORS,
});
