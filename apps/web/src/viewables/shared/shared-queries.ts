import { sharedViewablePath } from "@avazal/schema/api/viewables";
import {
  SharedDocument,
  type ShareToken,
} from "@avazal/schema/refs/viewable-share";
import { queryOptions } from "@tanstack/react-query";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { requestJson } from "@/lib/network/api";

export const sharedViewableQuery = (token: ShareToken) =>
  queryOptions({
    queryKey: ["shared-viewable", token] as const,
    queryFn: () => requestJson(SharedDocument, sharedViewablePath(token)),
    retry: false,
    meta: INLINE_ERRORS,
  });
