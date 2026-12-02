import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import type { NewRunDraft } from "@/agents/use-new-run";
import { AgentsComposer } from "@/components/agents/new-run/agents-composer";
import { forgetTab, shownTab, watchTabMoves } from "@/tabs/store/tab-store";

const drafts = new Map<string, NewRunDraft>();
watchTabMoves((from) => drafts.delete(from));

const draftFor = (tab: string) => {
  const draft = drafts.get(tab) ?? {};
  drafts.set(tab, draft);
  return draft;
};

export function NewTabRun({ tab }: { readonly tab: string }) {
  const navigate = useNavigate();
  const [draft] = useState(() => draftFor(tab));
  return (
    <AgentsComposer
      draft={draft}
      onStarted={(run) => {
        if (shownTab() === tab) {
          navigate({ to: "/agents", search: { run: run.id } });
        } else {
          forgetTab(tab);
        }
      }}
    />
  );
}
