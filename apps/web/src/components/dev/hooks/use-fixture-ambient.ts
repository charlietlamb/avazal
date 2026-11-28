import type { RunView } from "@avazal/schema/agents/runs/run";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { runKeys } from "@/agents/agents-queries";
import { detailOf } from "@/agents/run-detail";
import type { ChatData } from "@/chat/data/chat-data";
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
    if (scene === null || root === undefined) {
      return;
    }
    const run = sceneRun(ambientRunScene(scene), root);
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
