import { expect, test } from "bun:test";
import { Effect } from "effect";
import { headlineFrom } from "../../src/store/work-headline";

const moves = [
  ["Todo", "unstarted", "todo", "in_review"],
  ["In Progress", "started", "in_progress", "in_review"],
  ["Done", "completed", "shipped", "shipped"],
  ["Todo", "unstarted", "todo", "in_review"],
] as const;

test.each([
  false,
  true,
])("Linear move headlines (open PR: %s)", async (open) => {
  for (const [state, stateType, standalone, withPr] of moves) {
    const board = open ? withPr : standalone;
    const actual = await Effect.runPromise(
      headlineFrom(
        {
          id: "work",
          anchor: "linear:ENG-1",
          head_type: "linear.issue.moved",
          head_id: undefined,
          head_body: undefined,
          deploy_id: undefined,
          deploy_type: undefined,
          moved_after_deploy: false,
          open_change: open,
        },
        { title: "Fix billing", data: { state, stateType } }
      )
    );
    expect(actual).toEqual({
      key: "ENG-1",
      title: "Fix billing",
      board,
      ...(board === "in_review"
        ? {}
        : { linearState: { name: state, type: stateType } }),
    });
  }
});
