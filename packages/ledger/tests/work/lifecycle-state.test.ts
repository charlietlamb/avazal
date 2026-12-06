import { describe, expect, test } from "bun:test";
import { lifecycleState } from "../../src/work/lifecycle-state";

const linear = (data: unknown) =>
  lifecycleState("linear.issue.updated", () => Promise.resolve(data));

describe("lifecycleState", () => {
  test.each([
    [{ state: "Released", stateType: "Completed" }, "completed"],
    [{ state: "In Review", stateType: "mystery" }, "in review"],
    [{ state: "Done", stateType: "" }, "done"],
    [{ state: "Done" }, "done"],
    [{ stateType: "started" }, "started"],
    [{}, undefined],
    [null, undefined],
  ])("reads Linear %j as %p", async (data, expected) => {
    expect(await linear(data)).toBe(expected);
  });

  test("GitHub types never read the payload", async () => {
    const data = () => Promise.reject(new Error("read"));
    expect(await lifecycleState("github.issue.closed", data)).toBe("closed");
  });
});
