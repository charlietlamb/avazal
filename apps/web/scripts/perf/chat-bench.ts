import { existsSync, readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { STEP_MS } from "./media-session";

const TRACE_FILE = process.env.PERF_TRACE_FILE;

export const GENERAL = "C0GENERAL";

export interface Span {
  readonly durationMs: number;
  readonly name: string;
  readonly startMs: number;
}

export const percentile = (values: readonly number[], p: number) => {
  if (values.length === 0) {
    return Number.NaN;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(
    sorted.length - 1,
    Math.ceil((p / 100) * sorted.length) - 1
  );
  return sorted[Math.max(0, index)] ?? Number.NaN;
};

export const median = (values: readonly number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? Number.NaN;
};

export const readSpans = (from: number, to: number): readonly Span[] =>
  TRACE_FILE === undefined || !existsSync(TRACE_FILE)
    ? []
    : readFileSync(TRACE_FILE, "utf8")
        .split("\n")
        .filter((line) => line !== "")
        .map((line) => JSON.parse(line) as Span)
        .filter((span) => span.startMs >= from && span.startMs <= to)
        .map((span) => ({ ...span, startMs: span.startMs - from }));

export const stageTable = (samples: readonly (readonly Span[])[]) => {
  const names = new Map<string, { starts: number[]; durations: number[] }>();
  for (const spans of samples) {
    for (const span of spans) {
      const entry = names.get(span.name) ?? { starts: [], durations: [] };
      entry.starts.push(span.startMs);
      entry.durations.push(span.durationMs);
      names.set(span.name, entry);
    }
  }
  return [
    "| span | per sample | start (median) | ms (median) |",
    "|---|---|---|---|",
    ...[...names]
      .map(([name, { starts, durations }]) => ({
        name,
        count: starts.length / samples.length,
        startMs: median(starts),
        durationMs: median(durations),
      }))
      .sort((a, b) => a.startMs - b.startMs)
      .map(
        (row) =>
          `| ${row.name} | ${row.count.toFixed(1)} | +${row.startMs.toFixed(0)} | ${row.durationMs.toFixed(1)} |`
      ),
  ].join("\n");
};

export const signInSlack = async (page: Page) => {
  await page.goto("/", { timeout: STEP_MS });
  await page.evaluate(() => fetch("/api/dev/sign-in", { method: "POST" }));
  await page.goto("/", { timeout: STEP_MS });
  const { url } = await page.evaluate(async () => {
    const response = await fetch("/api/auth/oauth2/link", {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ providerId: "slack", callbackURL: "/chat" }),
    });
    return (await response.json()) as { readonly url: string };
  });
  const consent = await fetch(url, { redirect: "manual" });
  await page.goto(consent.headers.get("location") ?? "");
  let workspaceId = "";
  const deadline = Date.now() + STEP_MS;
  while (workspaceId === "" && Date.now() < deadline) {
    await page.waitForTimeout(500);
    workspaceId =
      (await page.evaluate(async () => {
        const rows = (await (
          await fetch("/v1/chat/workspaces")
        ).json()) as readonly { workspace: { id: string; provider: string } }[];
        return rows.find((row) => row.workspace.provider === "slack")?.workspace
          .id;
      })) ?? "";
  }
  await page.evaluate(
    (path) =>
      fetch(path, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ mode: "all" }),
      }),
    `/v1/chat/workspaces/${workspaceId}/import`
  );
  return workspaceId;
};

export const shownAt = (page: Page, text: string, settled = false) =>
  page.evaluate(
    ({ wanted, needsSettled }) =>
      new Promise<number>((resolve) => {
        const found = () =>
          [...document.querySelectorAll("[data-message-id], article")].some(
            (node) =>
              node.textContent?.includes(wanted) &&
              !(
                needsSettled &&
                (node.closest("[data-outbox]") !== null ||
                  node.querySelector("[data-outbox]") !== null)
              )
          );
        const done = () =>
          requestAnimationFrame(() =>
            requestAnimationFrame(() => resolve(Date.now()))
          );
        if (found()) {
          done();
          return;
        }
        const observer = new MutationObserver(() => {
          if (found()) {
            observer.disconnect();
            done();
          }
        });
        observer.observe(document.body, {
          attributes: true,
          childList: true,
          subtree: true,
          characterData: true,
        });
      }),
    { wanted: text, needsSettled: settled }
  );

export const openGeneral = async (page: Page, workspaceId: string) => {
  await page.goto(`/chat?workspace=${workspaceId}`);
  await page
    .locator("[data-design=chat-sidebar]")
    .getByText("general", { exact: true })
    .click({ timeout: STEP_MS });
};
