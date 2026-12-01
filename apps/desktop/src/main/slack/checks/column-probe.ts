import { ListFileInfo } from "@avazal/slack/mapping/lists/list-columns";
import { Effect, Option, Ref, type Schema } from "effect";
import { callSlack } from "../bridge/call-slack";
import { toSlackFailure } from "../transport/slack-errors";
import type { SlackWeb } from "../transport/web-api";
import type { ColumnCheckStep } from "./column-checks-report";

type Observed = Readonly<Record<string, unknown>>;
export type ListFile = (typeof ListFileInfo.Type)["file"];

export type Probe = <A, I>(
  check: ColumnCheckStep["check"],
  method: string,
  params: Readonly<Record<string, string>>,
  schema: Schema.Schema<A, I>,
  observe?: (value: A) => Observed
) => Effect.Effect<Option.Option<A>, never, SlackWeb>;

export const probeIn =
  (teamId: string, steps: Ref.Ref<readonly ColumnCheckStep[]>): Probe =>
  (check, method, params, schema, observe = () => ({})) => {
    const args = Object.keys(params);
    const record = (step: ColumnCheckStep) =>
      Ref.update(steps, (all) => [...all, step]);
    return callSlack(teamId, method, params, schema).pipe(
      Effect.tapBoth({
        onSuccess: (value) =>
          record({ check, method, args, ok: true, observed: observe(value) }),
        onFailure: (error) =>
          record({
            check,
            method,
            args,
            ok: false,
            error: toSlackFailure(error).reason,
          }),
      }),
      Effect.option
    );
  };

export const readList = (
  probe: Probe,
  listId: string,
  check: ColumnCheckStep["check"],
  observe: (file: ListFile) => Observed = () => ({})
) =>
  probe(check, "files.info", { file: listId }, ListFileInfo, ({ file }) =>
    observe(file)
  ).pipe(Effect.map(Option.map(({ file }) => file)));
