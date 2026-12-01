import type { Target } from "@avazal/schema/public/ids";
import { Effect } from "effect";
import { expectTarget } from "../target";
import { linear } from "./linear";
import type { TaskProvider } from "./model";
import { slack } from "./slack";

export const providers: readonly TaskProvider[] = [slack, linear];

const bySource = { slack, linear } as const;

export const providerFor = (source: keyof typeof bySource) => bySource[source];

const LIST_PROVIDERS = { ChatFile: slack, LinearList: linear } as const;
const TASK_PROVIDERS = { ListItem: slack, LinearIssue: linear } as const;

const LISTS = "a list id from lists_list (a Slack List or a Linear team)";
const TASKS = "a task id from tasks_list (a Slack List item or a Linear issue)";

/* Both adapters are picked here, once, from the shape of the id. */
export const listOf = (id: string) =>
  Effect.map(
    expectTarget(id, ["ChatFile", "LinearList"], LISTS),
    (target: Target & { _tag: keyof typeof LIST_PROVIDERS }) => {
      const provider = LIST_PROVIDERS[target._tag];
      return { provider, handle: provider.list(target) };
    }
  );

export const taskOf = (id: string) =>
  Effect.map(
    expectTarget(id, ["ListItem", "LinearIssue"], TASKS),
    (target: Target & { _tag: keyof typeof TASK_PROVIDERS }) => {
      const provider = TASK_PROVIDERS[target._tag];
      return { provider, handle: provider.task(target) };
    }
  );
