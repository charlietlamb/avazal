import { queryOptions } from "@tanstack/react-query";
import { fetchChangeRequestAccess } from "@/change-requests/change-requests-api";
import { INLINE_ERRORS } from "@/errors/error-policy";

export const changeRequestAccessQuery = queryOptions({
  queryKey: ["change-requests", "access"],
  queryFn: ({ signal }) => fetchChangeRequestAccess(signal),
  staleTime: Number.POSITIVE_INFINITY,
  meta: INLINE_ERRORS,
});
