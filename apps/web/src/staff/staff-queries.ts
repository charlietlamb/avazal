import { StaffUsage } from "@avazal/schema/staff/metrics";
import { queryOptions } from "@tanstack/react-query";
import { hasStatus, requestJson } from "@/lib/network/api";

export const staffUsageOptions = () =>
  queryOptions({
    queryKey: ["staff", "usage"],
    queryFn: ({ signal }) =>
      requestJson(StaffUsage, "/v1/staff/usage", { signal }).catch(
        (error: unknown) => {
          if (hasStatus(error, 403)) {
            return "forbidden" as const;
          }
          throw error;
        }
      ),
  });
