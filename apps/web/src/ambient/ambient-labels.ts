import { AMBIENT_LABELS_PATH, LabelView } from "@avazal/schema/ambient/api";
import { queryOptions } from "@tanstack/react-query";
import { Schema } from "effect";
import { requestJson } from "@/lib/network/api";

export const ambientLabelsQuery = queryOptions({
  queryKey: ["ambient", "labels"],
  queryFn: () => requestJson(Schema.Array(LabelView), AMBIENT_LABELS_PATH),
});
