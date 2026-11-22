import {
  DEMO_PATHS,
  DemoCatalogue,
  type DemoEvent,
  DemoFired,
  DemoStoryStarted,
} from "@avazal/schema/dev/demo-triggers";
import { queryOptions } from "@tanstack/react-query";
import { jsonBody, requestJson } from "@/lib/network/api";

export type DemoFire =
  | {
      readonly kind: "preset";
      readonly event: DemoEvent;
      readonly preset: string;
    }
  | { readonly kind: "story"; readonly story: string };

export const demoCatalogueQuery = queryOptions({
  queryKey: ["dev", "demo-catalogue"],
  queryFn: () =>
    requestJson(DemoCatalogue, DEMO_PATHS.catalogue, jsonBody("POST", {})),
  retry: false,
  staleTime: Number.POSITIVE_INFINITY,
});

export const fireDemo = async (fire: DemoFire) => {
  if (fire.kind === "story") {
    const started = await requestJson(
      DemoStoryStarted,
      DEMO_PATHS.story,
      jsonBody("POST", { story: fire.story })
    );
    return `Story ${started.story} running for ${started.durationMs / 1000}s`;
  }
  const fired = await requestJson(
    DemoFired,
    DEMO_PATHS.trigger,
    jsonBody("POST", { event: fire.event, preset: fire.preset })
  );
  return `Fired ${fired.summary}`;
};
