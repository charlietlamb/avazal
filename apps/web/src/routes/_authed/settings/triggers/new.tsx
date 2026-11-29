import type {
  TriggerDraft,
  TriggerScope,
} from "@avazal/schema/ambient/triggers/trigger";
import { createFileRoute, useRouterState } from "@tanstack/react-router";
import { NewTriggerPage } from "@/components/triggers/editor/new-trigger-page";

declare module "@tanstack/react-router" {
  interface HistoryState {
    readonly described?: TriggerDraft;
  }
}

interface NewTriggerSearch {
  readonly scope?: TriggerScope;
}

export const Route = createFileRoute("/_authed/settings/triggers/new")({
  validateSearch: (search: Record<string, unknown>): NewTriggerSearch => ({
    scope: search.scope === "team" ? "team" : undefined,
  }),
  component: NewTriggerRoute,
});

function NewTriggerRoute() {
  const { scope } = Route.useSearch();
  const described = useRouterState({
    select: ({ location }) => location.state.described,
  });
  return <NewTriggerPage described={described} scope={scope} />;
}
