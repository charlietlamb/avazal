import { describe, expect, mock, test } from "bun:test";
import { toConversationId } from "@avazal/schema/chat/ids";
import { WorkItemId } from "@avazal/schema/tasks/work";
import { Effect, Option } from "effect";
import { matchGithubTaskReferences } from "../src/worker/github-task-reference-match";

const first = WorkItemId.make("60069fac-0725-42f8-af51-15f3d90238f3");
const second = WorkItemId.make("f7a271c6-7824-4cc4-be0f-7dbe19fc0540");
const taskUrl =
  "https://www.avazal.com/chat?workspace=fixture&conversation=chcv_fixture&panel=list%3AF123&item=F123%3ARec1";
const keys = new Map([
  ["WORK-42", first],
  ["WORK-43", second],
]);
type Resolve = Parameters<typeof matchGithubTaskReferences<never>>[1];
const conversation = toConversationId("chcv_fixture");
const lookup = (ref: Parameters<Resolve>[0]) => {
  if (ref._tag === "Key") {
    return keys.get(ref.key);
  }
  if (
    ref.workspace === "fixture" &&
    ref.conversationId === conversation &&
    ref.fileId === "F123" &&
    ref.itemId === "Rec1"
  ) {
    return first;
  }
};
const resolve: Resolve = (ref) =>
  Effect.sync(() => Option.fromNullable(lookup(ref)));
const matchReferences = (
  text: Parameters<typeof matchGithubTaskReferences<never>>[0],
  read: Resolve = resolve
) => Effect.runSync(matchGithubTaskReferences(text, read));
const abstain = { _tag: "Abstain" } as const;
const matched = { _tag: "Matched", workItemId: first } as const;

describe("GitHub task references", () => {
  test("collapses a URL and repeated exact key for one item across title and body", () => {
    expect(
      matchReferences(
        { title: "Fix (WORK-42)", body: `[Task](${taskUrl}) and \`WORK-42\`.` },
        resolve
      )
    ).toEqual(matched);
  });

  test.each([
    "WORK-42 and WORK-43",
    "WORK-43 and WORK-42",
    "WORK-42 and WORK-99",
    "WORK-99 and WORK-42",
    `WORK-42 and ${taskUrl.replace("Rec1", "Rec2")}`,
    `WORK-42 and ${taskUrl}&item=F999%3ARec9`,
    `WORK-42 and ${taskUrl.replace("conversation=chcv_fixture&", "")}`,
    `WORK-42 and ${taskUrl.replace("panel=list%3AF123", "panel=list%3AF999")}`,
  ])("abstains without task details for %s", (body) => {
    expect(matchReferences({ body })).toEqual(abstain);
  });

  test("both disjoint projects abstain before eligibility, even when one reference is hidden", () => {
    const projects = [new Set([first]), new Set([second])];
    const text = { title: "WORK-42", body: "WORK-43" };

    for (const project of projects) {
      const isEligible = mock((id: WorkItemId) => project.has(id));
      for (const read of [
        resolve,
        (ref: Parameters<Resolve>[0]) =>
          Effect.map(
            resolve(ref),
            Option.filter((id) => id !== second)
          ),
      ]) {
        const match = matchReferences(text, read);
        const eligible =
          match._tag === "Matched" && isEligible(match.workItemId);
        expect(eligible).toBe(false);
        expect(match).toEqual(abstain);
      }
      expect(isEligible).not.toHaveBeenCalled();
    }
  });

  test.each([
    "_WORK-42_",
    "__WORK-42__",
    "___WORK-42___",
  ])("recognizes standalone underscore emphasis %s", (body) => {
    expect(matchReferences({ body })).toEqual(matched);
  });

  test.each([
    "_WORK-43_",
    "__WORK-43__",
    "___WORK-43___",
  ])("abstains on an emphasized second key, including when hidden: %s", (body) => {
    const text = { title: "WORK-42", body };
    const hideSecond: Resolve = (ref) =>
      Effect.map(
        resolve(ref),
        Option.filter((id) => id !== second)
      );
    expect(matchReferences(text)).toEqual(abstain);
    expect(matchReferences(text, hideSecond)).toEqual(abstain);
  });

  test.each([
    ["**", "**"],
    ["__", "__"],
    ["[", "]"],
    ["“", "”"],
    ["‘", "’"],
    ["<", ">"],
    ["[Task](", ")"],
  ])("recognizes a canonical URL surrounded by %s and %s", (open, close) => {
    expect(matchReferences({ body: `${open}${taskUrl}${close}.` })).toEqual(
      matched
    );
    expect(
      matchReferences({ body: `WORK-43 and ${open}${taskUrl}${close}` })
    ).toEqual(abstain);
  });

  test("does not remove a URL suffix without a paired opener", () => {
    expect(matchReferences({ body: `${taskUrl}**` })).toEqual(abstain);
  });

  test("does not infer a key from a branch, a partial identifier or an unrelated URL", () => {
    const resolver = () => {
      throw new Error("Nonreferences must not be looked up");
    };
    expect(
      matchReferences(
        {
          body: "work-42 WORK-042 WORK-42a X-WORK-42 αWORK-42 WORK-42_1 feature/WORK-42 prefix_WORK-42_suffix prefix__WORK-42__suffix _WORK-42__ __WORK-42_ https://example.test/__WORK-42__",
        },
        resolver
      )
    ).toEqual(abstain);
  });

  test("ignores a lookalike host and still recognizes a standalone key", () => {
    expect(
      matchReferences(
        { body: `${taskUrl.replace("avazal.com", "avazal.com.test")} WORK-42` },
        resolve
      )
    ).toEqual(matched);
  });
});
