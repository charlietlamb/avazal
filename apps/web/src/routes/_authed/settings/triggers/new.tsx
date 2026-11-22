import type { TriggerScope } from "@avazal/schema/ambient/triggers/trigger";
import { createFileRoute } from "@tanstack/react-router";
import { NewTriggerPage } from "@/components/triggers/editor/new-trigger-page";

interface NewTriggerSearch {
  readonly scope?: TriggerScope;
  readonly template?: string;
}

export const Route = createFileRoute("/_authed/settings/triggers/new")({
  validateSearch: (search: Record<string, unknown>): NewTriggerSearch => ({
    scope: search.scope === "team" ? "team" : undefined,
    template: typeof search.template === "string" ? search.template : undefined,
  }),
  component: NewTriggerRoute,
});

function NewTriggerRoute() {
  const { scope, template } = Route.useSearch();
  return <NewTriggerPage scope={scope} template={template} />;
}
