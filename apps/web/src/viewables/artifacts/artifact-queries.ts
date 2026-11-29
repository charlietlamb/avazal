import type { ArtifactId } from "@avazal/schema/agents/runs/artifacts";
import { artifactItemPath } from "@avazal/schema/agents/runs/artifacts-api";
import { queryOptions } from "@tanstack/react-query";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { request } from "@/lib/network/api";

export const artifactTextQuery = (id: ArtifactId) =>
  queryOptions({
    queryKey: ["artifact-text", id] as const,
    queryFn: async () => (await request(artifactItemPath(id, 0))).text(),
    staleTime: Number.POSITIVE_INFINITY,
    meta: INLINE_ERRORS,
  });
