import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { TaskStatus } from "@/components/chat/blocks/tasks/task-status";

test("only the in-progress status spins", () => {
  expect(renderToStaticMarkup(<TaskStatus status="in_progress" />)).toContain(
    "animate-spin"
  );
  for (const status of ["pending", "complete", "error"] as const) {
    expect(renderToStaticMarkup(<TaskStatus status={status} />)).not.toContain(
      "animate-spin"
    );
  }
});
