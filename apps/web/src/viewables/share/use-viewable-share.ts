import {
  viewableAccessPath,
  viewableResetPath,
} from "@avazal/schema/api/viewables";
import type { ViewableId } from "@avazal/schema/refs/viewable";
import {
  ViewableAccess,
  type ViewableLevel,
} from "@avazal/schema/refs/viewable-share";
import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { jsonBody, requestJson } from "@/lib/network/api";

const accessQuery = (id: ViewableId) =>
  queryOptions({
    queryKey: ["viewable-access", id] as const,
    queryFn: ({ signal }) =>
      requestJson(ViewableAccess, viewableAccessPath(id), { signal }),
    meta: INLINE_ERRORS,
  });

export function useViewableShare(id: ViewableId) {
  const client = useQueryClient();
  const query = useQuery(accessQuery(id));
  const settle = (access: ViewableAccess) =>
    client.setQueryData(accessQuery(id).queryKey, access);
  const level = useMutation({
    mutationFn: (next: ViewableLevel) =>
      requestJson(
        ViewableAccess,
        viewableAccessPath(id),
        jsonBody("PUT", { level: next })
      ),
    onSuccess: settle,
  });
  const reset = useMutation({
    mutationFn: () =>
      requestJson(ViewableAccess, viewableResetPath(id), { method: "POST" }),
    onSuccess: settle,
  });
  return {
    access: query.data ?? null,
    saving: level.isPending || reset.isPending,
    setLevel: level.mutate,
    resetLink: () => reset.mutate(),
  };
}
