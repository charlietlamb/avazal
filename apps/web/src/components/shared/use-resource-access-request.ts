import {
  RESOURCE_ACCESS_REQUESTS_PATH,
  ResourceAccessRequestStatus,
} from "@avazal/schema/access/resource-requests";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSessionUser } from "@/lib/auth/auth-session-actions";
import { jsonBody, request, requestJson } from "@/lib/network/api";

export function useResourceAccessRequest(sourceObjectId: string) {
  const user = useSessionUser();
  const client = useQueryClient();
  const queryKey = [
    "resource-access-request",
    user?.id,
    sourceObjectId,
  ] as const;
  const status = useQuery({
    queryKey,
    enabled: user !== null,
    queryFn: ({ signal }) =>
      requestJson(
        ResourceAccessRequestStatus,
        `${RESOURCE_ACCESS_REQUESTS_PATH}?${new URLSearchParams({ sourceObjectId })}`,
        { cache: "no-store", signal }
      ),
  });
  const send = useMutation({
    mutationFn: async () => {
      await request(
        RESOURCE_ACCESS_REQUESTS_PATH,
        jsonBody("POST", { sourceObjectId, email: user?.email })
      );
      return queryKey;
    },
    onSuccess: async (key) => {
      await client.cancelQueries({ queryKey: key, exact: true });
      client.setQueryData(key, { sent: true });
    },
  });
  return {
    sent: status.data?.sent === true,
    pending: user === null || status.isPending || send.isPending,
    submitting: send.isPending,
    submit: () => send.mutate(),
  };
}
