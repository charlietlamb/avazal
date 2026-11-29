import {
  TriggerDraft,
  type TriggerScope,
} from "@avazal/schema/ambient/triggers/trigger";
import { createFileRoute } from "@tanstack/react-router";
import { Option, Schema } from "effect";
import { NewTriggerPage } from "@/components/triggers/editor/new-trigger-page";

interface NewTriggerSearch {
  readonly draft?: TriggerDraft;
  readonly scope?: TriggerScope;
}

const decodeDraft = Schema.decodeUnknownOption(TriggerDraft);

export const Route = createFileRoute("/_authed/settings/triggers/new")({
  validateSearch: (search: Record<string, unknown>): NewTriggerSearch => ({
    draft: Option.getOrUndefined(decodeDraft(search.draft)),
    scope: search.scope === "team" ? "team" : undefined,
  }),
  component: NewTriggerRoute,
});

function NewTriggerRoute() {
  const { draft, scope } = Route.useSearch();
  return <NewTriggerPage described={draft} scope={scope} />;
}
