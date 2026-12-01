import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";
import { delegate } from "../delegate";
import { paginateRanked } from "../page";

export const PublicWorkLive = HttpApiBuilder.group(
  PublicApi,
  "work",
  (handlers) =>
    handlers
      .handle("get", ({ payload: { id, conversationId } }) =>
        delegate((api) =>
          api.work.detail({ path: { id }, urlParams: { conversationId } })
        )
      )
      .handle("complete", ({ payload: { id, requestId, ...request } }) =>
        delegate((api) =>
          api.work.complete({
            path: { id },
            payload: {
              ...request,
              requestId: requestId ?? crypto.randomUUID(),
            },
          })
        )
      )
      .handle("archive", ({ payload: { id, ...update } }) =>
        delegate((api) =>
          api.work.setArchived({ path: { id }, payload: update })
        )
      )
      .handle("merge_rule", ({ payload: { id, ...update } }) =>
        delegate((api) =>
          api.work.setMergeRule({ path: { id }, payload: update })
        )
      )
      .handle("candidates", ({ payload }) =>
        paginateRanked("work.candidates", payload, (api) =>
          api.githubWork.candidates()
        )
      )
      .handle("link", ({ payload: { id, ...link } }) =>
        delegate((api) =>
          api.workDevelopment.link({ path: { id }, payload: link })
        )
      )
      .handle("choose_pull", ({ payload: { id, ...choice } }) =>
        delegate((api) =>
          api.workDevelopment.choose({ path: { id }, payload: choice })
        )
      )
      .handle("unlink", ({ payload: { id, ...scope } }) =>
        delegate((api) =>
          api.workDevelopment.unlink({ path: { id }, urlParams: scope })
        )
      )
      .handle("attach", ({ payload: { id, ...link } }) =>
        delegate((api) =>
          api.workDocuments.link({ path: { id }, payload: link })
        )
      )
      .handle("detach", ({ payload: { id, documentId, conversationId } }) =>
        delegate((api) =>
          api.workDocuments.unlink({
            path: { id, documentId },
            urlParams: { conversationId },
          })
        )
      )
);
