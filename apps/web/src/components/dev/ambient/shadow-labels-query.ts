import { AMBIENT_LABELS_PATH, ShadowLabel } from "@avazal/schema/ambient/api";
import { queryOptions } from "@tanstack/react-query";
import { Schema } from "effect";
import { POLL } from "@/data/policy";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { requestJson } from "@/lib/network/api";

export const shadowLabelsQuery = () =>
  queryOptions({
    queryKey: ["ambient-labels"] as const,
    queryFn: ({ signal }) =>
      requestJson(Schema.Array(ShadowLabel), AMBIENT_LABELS_PATH, { signal }),
    refetchInterval: POLL.idle,
    meta: INLINE_ERRORS,
  });
