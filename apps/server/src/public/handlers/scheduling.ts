import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";
import { delegate } from "../delegate";

export const PublicAvailabilityLive = HttpApiBuilder.group(
  PublicApi,
  "availability",
  (handlers) =>
    handlers
      .handle("get", ({ payload }) =>
        delegate((api) => api.scheduling.preferences({ urlParams: payload }))
      )
      .handle("update", ({ payload }) =>
        delegate((api) => api.scheduling.updatePreferences({ payload }))
      )
      .handle("find", ({ payload }) =>
        delegate((api) => api.scheduling.suggest({ payload }))
      )
);

export const PublicMeetingsLive = HttpApiBuilder.group(
  PublicApi,
  "meetings",
  (handlers) =>
    handlers
      .handle("get", ({ payload }) =>
        delegate((api) => api.scheduling.meeting({ urlParams: payload }))
      )
      .handle("book", ({ payload }) =>
        delegate((api) => api.scheduling.confirm({ payload }))
      )
);
