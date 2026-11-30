import { viewableSharePath } from "@avazal/schema/api/viewables";
import type { ViewableId } from "@avazal/schema/refs/viewable";
import { ViewableShare } from "@avazal/schema/refs/viewable-share";
import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { Schema } from "effect";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { request, requestJson } from "@/lib/network/api";

const shareQuery = (id: ViewableId) =>
  queryOptions({
    queryKey: ["viewable-share", id] as const,
    queryFn: () =>
      requestJson(Schema.NullOr(ViewableShare), viewableSharePath(id)),
    meta: INLINE_ERRORS,
  });

const setPublic = async (id: ViewableId, on: boolean) => {
  const path = viewableSharePath(id);
  if (on) {
    return requestJson(ViewableShare, path, { method: "PUT" });
  }
  await request(path, { method: "DELETE" });
  return null;
};

export function useViewableShare(id: ViewableId) {
  const client = useQueryClient();
  const query = useQuery(shareQuery(id));
  const mutation = useMutation({
    mutationFn: (on: boolean) => setPublic(id, on),
    onSuccess: (share) => client.setQueryData(shareQuery(id).queryKey, share),
  });
  return {
    share: query.data ?? null,
    saving: mutation.isPending,
    setPublic: mutation.mutate,
  };
}
