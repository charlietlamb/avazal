import { afterAll, expect, mock, test } from "bun:test";
import {
  DEFAULT_GITHUB_SCOPE,
  type GithubScope,
} from "@avazal/ledger/schema/github-scope";
import { installDom } from "@avazal/ui/lib/test-dom";
import { act } from "react";
import { createRoot } from "react-dom/client";

const { restore, window } = installDom();

afterAll(restore);

const render = async (
  scope: GithubScope,
  onChange: (scope: GithubScope) => void
) => {
  const { GitHubActivity } = await import(
    "@/ledger/features/sources/github-activity"
  );
  const host = window.document.createElement("main");
  window.document.body.append(host);
  const root = createRoot(host as never);
  await act(() =>
    root.render(
      <GitHubActivity disabled={false} onChange={onChange} scope={scope} />
    )
  );
  return host;
};

const click = (element: unknown) =>
  act(() => (element as unknown as HTMLElement).click());

const chip = (host: Awaited<ReturnType<typeof render>>, label: string) =>
  [...host.querySelectorAll("button[aria-pressed]")].find(
    (button) => button.textContent === label
  );

test("summarises each family and opens pull requests and pushes", async () => {
  const host = await render(
    {
      ...DEFAULT_GITHUB_SCOPE,
      checks: { enabled: true, actions: ["failed"] },
      issues: { enabled: false, actions: [] },
    },
    () => undefined
  );
  expect(host.textContent).toContain("Failures only");
  expect(host.textContent).toContain("Off");
  expect(host.textContent).toContain("1 branch");
  expect(chip(host, "Merged")?.getAttribute("aria-pressed")).toBe("true");
  expect(chip(host, "Default branch")?.getAttribute("aria-pressed")).toBe(
    "true"
  );
});

test("turns a family off and drops one action", async () => {
  const onChange = mock<(scope: GithubScope) => void>();
  const host = await render(DEFAULT_GITHUB_SCOPE, onChange);
  await click(host.querySelector('[aria-label="Reviews"]'));
  expect(onChange).toHaveBeenLastCalledWith({
    ...DEFAULT_GITHUB_SCOPE,
    reviews: { ...DEFAULT_GITHUB_SCOPE.reviews, enabled: false },
  });
  await click(chip(host, "Edited"));
  expect(onChange.mock.lastCall?.[0].pulls.actions).not.toContain("edited");
});
