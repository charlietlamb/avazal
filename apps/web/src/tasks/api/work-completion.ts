import type { WorkItemId } from "@avazal/schema/tasks/work";
import {
  WorkCompletion,
  type WorkCompletionRequest,
} from "@avazal/schema/tasks/work-completion";
import { jsonBody, requestJson } from "@/lib/network/api";

const path = (id: WorkItemId) => `/v1/work/items/${id}/completion`;
export const requestWorkCompletion = (
  id: WorkItemId,
  request: WorkCompletionRequest
) => requestJson(WorkCompletion, path(id), jsonBody("PUT", request));
