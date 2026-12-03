import { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { createFileRoute } from "@tanstack/react-router";
import { Option, Schema } from "effect";
import { credentialsQuery } from "@/agents/agents-queries";
import {
  type TriggersSearch,
  TriggersSection,
} from "@/components/triggers/triggers-section";
import { queryClient } from "@/query-client";
import { CAUSE_LABEL, STATUS_LABEL } from "@/triggers/trigger-runs";
import {
  triggerRunsQuery,
  triggerSkipsQuery,
  triggersQuery,
} from "@/triggers/triggers-queries";
import { workspaceFeaturesQuery } from "@/workspace-features/workspace-features-queries";

const triggerIdOf = (value: unknown) =>
  Option.getOrUndefined(Schema.decodeUnknownOption(TriggerId)(value));

const keyOf = <Key extends string>(
  labels: Readonly<Record<Key, string>>,
  value: unknown
) =>
  typeof value === "string" && Object.hasOwn(labels, value)
    ? (value as Key)
    : undefined;

export const Route = createFileRoute("/_authed/settings/triggers/")({
  validateSearch: (search: Record<string, unknown>): TriggersSearch => ({
    cause: keyOf(CAUSE_LABEL, search.cause),
    status: keyOf(STATUS_LABEL, search.status),
    describe:
      typeof search.describe === "string" && search.describe.trim() !== ""
        ? search.describe
        : undefined,
    of: triggerIdOf(search.of),
    run: typeof search.run === "string" ? search.run : undefined,
    trigger: triggerIdOf(search.trigger),
    view: search.view === "runs" ? "runs" : undefined,
  }),
  loader: ({ context }) => {
    if (context.session !== "signedIn") {
      return;
    }
    const features = queryClient.getQueryData(workspaceFeaturesQuery.queryKey);
    if (features) {
      return features.triggers ? prefetchTriggers() : undefined;
    }
    queryClient
      .ensureQueryData(workspaceFeaturesQuery)
      .then((loaded) => (loaded.triggers ? prefetchTriggers() : undefined))
      .catch(() => undefined);
  },
  component: TriggersRoute,
});

function prefetchTriggers() {
  return Promise.all([
    queryClient.ensureQueryData(triggersQuery()),
    queryClient.ensureQueryData(triggerRunsQuery()),
    queryClient.ensureQueryData(triggerSkipsQuery()),
    queryClient.ensureQueryData(credentialsQuery()),
  ]).catch(() => undefined);
}

function TriggersRoute() {
  return <TriggersSection search={Route.useSearch()} />;
}
