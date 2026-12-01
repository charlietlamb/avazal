import { CurrentMember } from "@avazal/schema/principal";
import { OutsideRun } from "@avazal/schema/public/agent-authentication";
import {
  fitsMove,
  moveWords,
  stanceOf,
  withUpdates,
} from "@avazal/schema/tasks/task-stance";
import type { TaskValueUpdate } from "@avazal/schema/tasks/tasks";
import { Effect } from "effect";
import type { TaskRow } from "./model";

export const keepsJudgedMove = (
  row: TaskRow,
  updates: readonly TaskValueUpdate[]
) =>
  Effect.gen(function* () {
    const member = yield* CurrentMember;
    const move = member.agent?.run?.places?.find(
      (place) => place.task === row.id && place.move !== undefined
    )?.move;
    if (move === undefined) {
      return;
    }
    const { fields } = row.list;
    const before = stanceOf(fields, row.task.values);
    const after = stanceOf(fields, withUpdates(row.task.values, updates));
    if (before === null || after === null || fitsMove(move, before, after)) {
      return;
    }
    return yield* new OutsideRun({
      message: `The message this run is about says ${moveWords(move)}, so this task can't move to ${after}. Leave its status as it is.`,
    });
  }).pipe(Effect.withSpan("PublicTasks.keepsJudgedMove"));
