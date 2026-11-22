import type { RunView } from "@avazal/schema/agents/runs/run";
import type { MessageAmbient } from "@avazal/schema/ambient/api";
import type { MessageRef } from "@avazal/schema/ambient/classification";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { runKeys } from "@/agents/agents-queries";
import { detailOf } from "@/agents/run-detail";
import { ambientKeys } from "@/ambient/ambient-queries";
import type { ChatData } from "@/chat/data/chat-data";
import { issueLink } from "@/components/dev/ambient/shadow-label-fixtures";
import { fixtureThreadRoot } from "@/components/dev/chat/fixtures/fixture-thread-root";
import {
  type AmbientScene,
  ambientRunScene,
} from "@/components/dev/chat/scenes/chat-ambient-scenes";
import { sceneRun } from "@/components/dev/chat/scenes/chat-run-scenes";
import { seedQuery } from "@/components/dev/mail/seed-query";

const FIXTURE_TRIGGER = "trg_fixture" as TriggerId;

export function useFixtureAmbient(scene: AmbientScene | null, data: ChatData) {
  const queryClient = useQueryClient();
  const root = fixtureThreadRoot(data);
  useState(() => {
    queryClient.setQueryDefaults(ambientKeys.all, { enabled: false });
    if (scene === null || root === undefined) {
      return;
    }
    const message: MessageRef = {
      source: "chat",
      conversationId: root.conversationId,
      id: root.id,
    };
    const runScene = ambientRunScene(scene);
    if (runScene === null) {
      seedQuery<MessageAmbient>(queryClient, ambientKeys.message(message), {
        message,
        verdict: null,
        links: [issueLink("DATA-412", "Export hangs on big CSVs")],
        effects: [],
      });
      return;
    }
    const run = sceneRun(runScene, root);
    const view = { ...run.view, triggerId: FIXTURE_TRIGGER };
    queryClient.setQueryData<readonly RunView[]>(
      runKeys.list(),
      (runs = []) => [...runs, view]
    );
    seedQuery(
      queryClient,
      runKeys.detail(view.id),
      detailOf({ run: view, events: run.events })
    );
  });
}
