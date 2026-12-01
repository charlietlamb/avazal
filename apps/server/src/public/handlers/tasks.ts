import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";

export const PublicTasksLive = HttpApiBuilder.group(
  PublicApi,
  "tasks",
  (handlers) => handlers
);
