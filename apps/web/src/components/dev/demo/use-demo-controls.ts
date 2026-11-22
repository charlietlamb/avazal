import type { DemoPresetInfo, DemoState } from "@avazal/schema/dev/demo";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Schema } from "effect";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { apiErrorBody } from "@/lib/network/api";
import {
  demoCommands,
  demoPresetsQuery,
  demoScenariosQuery,
  demoStateQuery,
} from "./demo-api";

const GROUPS: readonly { readonly kind: string; readonly label: string }[] = [
  { kind: "Email", label: "Email" },
  { kind: "Message", label: "Slack messages" },
  { kind: "Reply", label: "Thread replies" },
  { kind: "Reaction", label: "Reactions" },
  { kind: "Typing", label: "Typing" },
  { kind: "Edit", label: "Edits" },
  { kind: "Merge", label: "GitHub" },
  { kind: "Invite", label: "Calendar" },
  { kind: "AgentRun", label: "Agent runs" },
];

const groupsOf = (presets: readonly DemoPresetInfo[]) =>
  GROUPS.map(({ kind, label }) => ({
    label,
    presets: presets.filter((preset) => preset.kind === kind),
  })).filter((group) => group.presets.length > 0);

const serverError = apiErrorBody(Schema.Struct({ error: Schema.String }));

export const useDemoControls = () => {
  const client = useQueryClient();
  const presets = useQuery(demoPresetsQuery);
  const scenarios = useQuery(demoScenariosQuery);
  const state = useQuery(demoStateQuery);
  const command = useMutation({
    mutationFn: (run: () => Promise<DemoState>) => run(),
    meta: INLINE_ERRORS,
    onSuccess: (next) => client.setQueryData(demoStateQuery.queryKey, next),
  });
  const run = (action: () => Promise<DemoState>) => command.mutate(action);
  const current = state.data ?? scenarios.data?.state;
  return {
    available: presets.isSuccess,
    unavailable: presets.isError,
    groups: groupsOf(presets.data?.presets ?? []),
    scenarios: scenarios.data?.scenarios ?? [],
    state: current,
    error: command.error
      ? (serverError(command.error)?.error ?? command.error.message)
      : null,
    actions: {
      fire: (preset: string) => run(() => demoCommands.fire({ preset })),
      next: () => run(demoCommands.next),
      pick: (name: string) => run(() => demoCommands.pick(name)),
      toggle: () =>
        run(current?.playing === true ? demoCommands.stop : demoCommands.play),
    },
  };
};

export type DemoControls = ReturnType<typeof useDemoControls>;
