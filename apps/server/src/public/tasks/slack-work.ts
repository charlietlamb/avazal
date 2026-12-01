import type { ConversationId } from "@avazal/schema/chat/ids";
import { Unsupported } from "@avazal/schema/public/errors";
import type { TaskWork } from "@avazal/schema/public/tasks";
import { objectUrl } from "@avazal/schema/refs/parsers/avazal";
import type { WorkItemId } from "@avazal/schema/tasks/work";
import type { WorkItemDetail } from "@avazal/schema/tasks/work-detail";
import type { WorkDocument } from "@avazal/schema/tasks/work-documents";
import { Effect } from "effect";
import type { TaskRow, WorkHandle } from "./model";
import { call } from "./relay";

const documentOf = (document: WorkDocument) =>
  document._tag === "Readable"
    ? {
        id: document.node.id,
        url: objectUrl(document.node.id),
        name: document.node.name,
      }
    : {
        id: document.documentId,
        url: objectUrl(document.documentId),
        name: null,
      };

const workOf = (id: WorkItemId, detail: WorkItemDetail): TaskWork => ({
  id,
  development:
    detail.development === null || detail.development.kind === "unavailable"
      ? null
      : {
          kind: detail.development.kind,
          url: detail.development.url,
          repository: detail.development.repository,
          branch: detail.development.branch,
          pulls: detail.development.pulls.map(
            ({ id: pullId, number, url, state }) => ({
              id: pullId,
              number,
              url,
              state,
            })
          ),
          selectedPullId: detail.development.selectedPullId,
        },
  documents: detail.documents.map(documentOf),
  completeOnMerge: detail.automation.enabled,
  archived: detail.task.archived ?? false,
});

export const slackWork = (
  conversationId: ConversationId,
  row: TaskRow
): WorkHandle | null => {
  const id = row.task.work?.id;
  if (id === undefined) {
    return null;
  }
  const scope = { conversationId };
  const path = { id };
  return {
    detail: Effect.map(
      call((api) => api.work.detail({ path, urlParams: scope })),
      (detail) => workOf(id, detail)
    ),
    setArchived: (archived) =>
      Effect.asVoid(
        call((api) =>
          api.work.setArchived({ path, payload: { ...scope, archived } })
        )
      ),
    setMergeRule: (enabled) =>
      Effect.asVoid(
        call((api) =>
          api.work.setMergeRule({ path, payload: { ...scope, enabled } })
        )
      ),
    develop: (change) =>
      Effect.gen(function* () {
        const current = yield* call((api) =>
          api.workDevelopment.read({ path, urlParams: scope })
        );
        const version = current === null ? null : current.version;
        if (change === null) {
          return version === null
            ? undefined
            : yield* call((api) =>
                api.workDevelopment.unlink({
                  path,
                  urlParams: { ...scope, expectedVersion: version },
                })
              );
        }
        if (typeof change === "string") {
          return yield* call((api) =>
            api.workDevelopment.link({
              path,
              payload: { ...scope, url: change, expectedVersion: version },
            })
          );
        }
        if (version === null) {
          return yield* new Unsupported({
            message:
              "Link a branch or pull request with development: <url> before choosing a pull request.",
          });
        }
        return yield* call((api) =>
          api.workDevelopment.choose({
            path,
            payload: {
              ...scope,
              pullId: change.pullId,
              expectedVersion: version,
            },
          })
        );
      }).pipe(Effect.asVoid),
  };
};
