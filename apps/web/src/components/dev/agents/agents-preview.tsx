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
  FIXTURE_DEVICES,
  FIXTURE_RUNS,
  INVITE_RUN,
  OFFLINE_CREDENTIALS,
  REVIEW_RUN,
  STREAM_LIVE,
  STREAM_RUN,
} from "@/components/dev/agents/agent-fixtures";
import { localActions } from "@/components/dev/agents/local-actions";
import type { AgentsState } from "@/components/dev/dev-states";
import { useFixtureSidebarData } from "@/components/dev/hooks/use-fixture-sidebar-data";
import { seedQuery } from "@/components/dev/mail/seed-query";
import { PREVIEW_USER } from "@/components/dev/preview-user";
import { InDesktopApp } from "@/lib/desktop/in-desktop-app";

const STEP_MS = 700;
const PENDING = new Promise<never>(() => undefined);
const OFFLINE_STATES: ReadonlySet<AgentsState> = new Set([
  "mac-offline",
  "browser-fallback",
]);

const SELECTED: Readonly<Record<AgentsState, AgentRunId | null>> = {
  "needs-you": INVITE_RUN.view.id,
  streaming: STREAM_RUN.view.id,
  review: REVIEW_RUN.view.id,
  failed: FAILED_RUN.view.id,
  "new-run": null,
  empty: null,
  loading: null,
  done: DONE_RUN.view.id,
  "mac-offline": null,
  "browser-fallback": null,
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
    seedQuery(
      queryClient,
      runKeys.credentials(),
      OFFLINE_STATES.has(state) ? OFFLINE_CREDENTIALS : FIXTURE_CREDENTIALS
    );
    seedQuery(queryClient, runKeys.devices(), FIXTURE_DEVICES);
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
    const envelopes = STREAM_LIVE.values();
    const timer = setInterval(() => {
      const next = envelopes.next();
      if (next.done) {
        clearInterval(timer);
      } else {
        applyEnvelope(queryClient, next.value.runId, next.value);
      }
    }, STEP_MS);
    return () => clearInterval(timer);
  }, [queryClient, state]);
  return (
    <InDesktopApp value={state === "mac-offline"}>
      <RunActionsOverride value={localActions(queryClient)}>
        <AgentsScreen
          live={false}
          onSelect={setSelected}
          selectedId={selected}
          user={PREVIEW_USER}
        />
      </RunActionsOverride>
    </InDesktopApp>
  );
}
