import { expect, test } from "bun:test";
import type { AiSettings } from "@avazal/schema/mail/ai";
import { MutationObserver, QueryClient } from "@tanstack/react-query";
import {
  AI_SETTINGS_SCOPE,
  type AiSettingsPatch,
} from "@/drafts/draft-settings-state";
import { updateAiSettings } from "@/drafts/update-ai-settings";
import { aiSettingsQuery } from "@/settings/api/settings-queries";

test("a toggle and an instructions save in flight together both keep their change", async () => {
  const queryClient = new QueryClient();
  queryClient.setQueryData(aiSettingsQuery.queryKey, {
    draftsEnabled: false,
    instructions: "",
  });
  const sent: AiSettings[] = [];
  const releases: (() => void)[] = [];
  const put = (settings: AiSettings) => {
    sent.push(settings);
    return new Promise<AiSettings>((resolve) => {
      releases.push(() => resolve(settings));
    });
  };
  const update = updateAiSettings(queryClient, put);
  const observer = () =>
    new MutationObserver<AiSettings, Error, AiSettingsPatch>(queryClient, {
      mutationFn: update,
      scope: AI_SETTINGS_SCOPE,
    });
  const toggled = observer().mutate({ draftsEnabled: true });
  const saved = observer().mutate({ instructions: "Short and warm." });
  await Bun.sleep(0);
  expect(sent).toHaveLength(1);
  releases[0]?.();
  await toggled;
  await Bun.sleep(0);
  releases[1]?.();
  await saved;
  expect(sent).toEqual([
    { draftsEnabled: true, instructions: "" },
    { draftsEnabled: true, instructions: "Short and warm." },
  ]);
  expect(queryClient.getQueryData(aiSettingsQuery.queryKey)).toEqual({
    draftsEnabled: true,
    instructions: "Short and warm.",
  });
});
