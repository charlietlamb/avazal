import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { runKeys } from "@/agents/agents-queries";
import { detailOf } from "@/agents/run-detail";
import type { ChatData } from "@/chat/data/chat-data";
import { FIXTURE_CREDENTIALS } from "@/components/dev/agents/agent-fixtures";
import { localActions } from "@/components/dev/agents/local-actions";
import { fixtureThreadRoot } from "@/components/dev/chat/fixtures/fixture-thread-root";
import {
  type RunScene,
  sceneRun,
} from "@/components/dev/chat/scenes/chat-run-scenes";
import { seedQuery } from "@/components/dev/mail/seed-query";

export function useFixtureRuns(scene: RunScene | null, data: ChatData) {
  const queryClient = useQueryClient();
  const root = fixtureThreadRoot(data);
  useState(() => {
    const runs =
      scene === null || root === undefined ? [] : [sceneRun(scene, root)];
    seedQuery(queryClient, runKeys.credentials(), FIXTURE_CREDENTIALS);
    seedQuery(
      queryClient,
      runKeys.list(),
      runs.map((run) => run.view)
    );
    for (const run of runs) {
      seedQuery(
        queryClient,
        runKeys.detail(run.view.id),
        detailOf({ run: run.view, events: run.events })
      );
    }
  });
  return localActions(queryClient);
}
