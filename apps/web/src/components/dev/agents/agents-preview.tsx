import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { runKeys } from "@/agents/agents-queries";
import { detailOf } from "@/agents/run-detail";
import { RunActionsOverride } from "@/agents/use-run-actions";
import { applyEnvelope } from "@/agents/use-run-transcript";
import { AgentsScreen } from "@/components/agents/agents-screen";
import {
  DONE_RUN,
  FAILED_RUN,
  FIXTURE_CREDENTIALS,
  FIXTURE_RUNS,
  INVITE_RUN,
  REVIEW_RUN,
  STREAM_LIVE,
  STREAM_RUN,
} from "@/components/dev/agents/agent-fixtures";
import { localActions } from "@/components/dev/agents/local-actions";
import type { AgentsState } from "@/components/dev/dev-states";
import { useFixtureSidebarData } from "@/components/dev/hooks/use-fixture-sidebar-data";
import { seedQuery } from "@/components/dev/mail/seed-query";
import { PREVIEW_USER } from "@/components/dev/preview-user";

const STEP_MS = 700;
const PENDING = new Promise<never>(() => undefined);

const SELECTED: Readonly<Record<AgentsState, AgentRunId | null>> = {
  "needs-you": INVITE_RUN.view.id,
  streaming: STREAM_RUN.view.id,
  review: REVIEW_RUN.view.id,
  failed: FAILED_RUN.view.id,
  "new-run": null,
  empty: null,
  loading: null,
  done: DONE_RUN.view.id,
};

export function AgentsPreview({ state }: { readonly state: AgentsState }) {
  const queryClient = useQueryClient();
  useFixtureSidebarData();
  useState(() => {
    const runs = state === "empty" ? [] : FIXTURE_RUNS;
    if (state === "loading") {
      queryClient
        .prefetchQuery({ queryKey: runKeys.list(), queryFn: () => PENDING })
        .catch(() => undefined);
    } else {
      seedQuery(
        queryClient,
        runKeys.list(),
        runs.map((run) => run.view)
      );
    }
    seedQuery(queryClient, runKeys.credentials(), FIXTURE_CREDENTIALS);
    for (const run of runs) {
      seedQuery(
        queryClient,
        runKeys.detail(run.view.id),
        detailOf({ run: run.view, events: run.events })
      );
    }
  });
  const [selected, setSelected] = useState(SELECTED[state]);
  useEffect(() => {
    if (state !== "streaming") {
      return;
    }
    const timers = STREAM_LIVE.map((envelope, index) =>
      setTimeout(
        () => applyEnvelope(queryClient, envelope.runId, envelope),
        (index + 1) * STEP_MS
      )
    );
    return () => {
      for (const timer of timers) {
        clearTimeout(timer);
      }
    };
  }, [queryClient, state]);
  return (
    <RunActionsOverride value={localActions(queryClient)}>
      <AgentsScreen
        live={false}
        onSelect={setSelected}
        selectedId={selected}
        user={PREVIEW_USER}
      />
    </RunActionsOverride>
  );
}
