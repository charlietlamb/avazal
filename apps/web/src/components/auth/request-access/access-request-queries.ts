import {
  queryOptions,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import {
  fetchMyAccessRequest,
  sendAccessRequest,
} from "@/components/auth/request-access/access-requests-api";
import { INLINE_ERRORS } from "@/errors/error-policy";

const MY_ACCESS_REQUEST_KEY = ["access-requests", "mine"] as const;

export const myAccessRequestQuery = () =>
  queryOptions({
    queryKey: MY_ACCESS_REQUEST_KEY,
    queryFn: ({ signal }) => fetchMyAccessRequest(signal),
    refetchOnWindowFocus: "always",
    meta: INLINE_ERRORS,
  });

export function useSendAccessRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: sendAccessRequest,
    meta: INLINE_ERRORS,
    onSuccess: (saved) =>
      queryClient.setQueryData(MY_ACCESS_REQUEST_KEY, saved),
  });
}
