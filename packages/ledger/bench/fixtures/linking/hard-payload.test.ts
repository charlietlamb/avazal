import { expect, test } from "bun:test";
import { set } from "./hard-view";

const truth = new Map(set.actors.map((actor) => [actor.actor, actor]));
const linear = set.events.filter(({ input }) =>
  input.type.startsWith("linear.issue.")
);
const emailKey = "@";

test("every Linear event carries the acting user as data.actor with name and email", () => {
  expect(linear.length).toBeGreaterThan(900);
  for (const { input } of linear) {
    const acting = input.data?.actor as { email: string; name: string };
    expect(acting.name.length).toBeGreaterThan(0);
    expect(acting.email).toContain(emailKey);
    expect(truth.get(input.actor ?? "")?.hints.email).toBe(acting.email);
    expect(input.data?.creatorEmail).toContain(emailKey);
    expect(input.data?.assigneeEmail).toContain(emailKey);
  }
  const created = linear.filter(({ input }) => input.type.endsWith("created"));
  for (const { input } of created) {
    const acting = input.data?.actor as { email: string };
    expect(acting.email).toBe(input.data?.creatorEmail as string);
  }
});

test("vendor and member identities both appear as acting Linear users", () => {
  const emails = new Set(
    linear.map(({ input }) => (input.data?.actor as { email: string }).email)
  );
  expect(emails.has("triage@vendorsupport.example")).toBe(true);
  expect(emails.size).toBeGreaterThan(10);
});

test("Slack and GitHub PR payloads stay free of emails while commits keep author fields", () => {
  const withEmail = (prefix: string) =>
    set.events.filter(
      ({ input }) =>
        input.type.startsWith(prefix) &&
        JSON.stringify(input.data).includes(emailKey)
    );
  expect(withEmail("slack.")).toEqual([]);
  expect(withEmail("github.pull_request.")).toEqual([]);
  const commits = set.events.filter(({ input }) =>
    input.type.startsWith("github.commit.")
  );
  expect(commits.length).toBeGreaterThan(0);
  expect(
    commits.every(({ input }) => typeof input.data?.authorEmail === "string")
  ).toBe(true);
});
