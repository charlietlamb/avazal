import { expect, type Page, test } from "@playwright/test";
import { serveWatch } from "../ledger/serve-watch";

test.skip(
  process.env.VITE_LEDGER_API_URL !== "/api/ledger",
  "needs the Ledger proxy enabled with VITE_LEDGER_API_URL=/api/ledger"
);

const groupLabel = /Alex started recording in 3 channels/;
const channelCount = /in 3 channels/;
const channelLabels = [
  /design-studio/,
  /project-orbit/,
  /release-notes/,
  /support/,
] as const;
const names = ["design-studio", "project-orbit", "release-notes", "support"];
const events = names.map((name, index) => {
  const occurredAt = `2026-12-08T12:0${index < 3 ? 6 : 5}:${30 - index}.000Z`;
  const target = `CEXAMPLE${index}`;
  return {
    id: `evt_recording_${index}`,
    seq: names.length - index,
    organizationId: "org_example",
    sourceId: "src_recording_example",
    type: "avazal.source.target_added",
    subject: "source:src_recording_example",
    actor: "member:alex",
    title: `Started recording #${name}`,
    occurredAt,
    receivedAt: occurredAt,
    timeSource: "provided",
    refs: [],
    data: { target, name, restricted: index < 2, actorName: "Alex Rivera" },
  };
});

async function serveRecordingLog(page: Page) {
  await page.clock.setFixedTime(new Date("2026-12-08T12:10:00Z"));
  await serveWatch(page, () => events.length);
  await page.route("**/api/ledger/v1/events.search", (route) =>
    route.fulfill({
      json: { items: events, nextCursor: null, asOfSeq: events.length },
    })
  );
  await page.route("**/api/ledger/v1/events.get", (route) => {
    const { id } = route.request().postDataJSON();
    const event = events.find((candidate) => candidate.id === id);
    return event
      ? route.fulfill({ json: event })
      : route.fulfill({ status: 404, json: { _tag: "NotFound" } });
  });
  await page.route("**/api/ledger/v1/sources.list", (route) =>
    route.fulfill({
      json: {
        items: [{ id: "src_recording_example", kind: "slack", name: "Slack" }],
      },
    })
  );
}

for (const colorScheme of ["dark", "light"] as const) {
  test(`recording bursts are collapsible in the Log (${colorScheme})`, async ({
    page,
  }, info) => {
    await serveRecordingLog(page);
    await page.emulateMedia({ colorScheme });
    await page.goto("/log");

    const log = page.getByTestId("log-scroll");
    const group = log.getByRole("button", {
      name: groupLabel,
    });
    const child = log.getByRole("button", { name: channelLabels[1] });
    const single = log.getByRole("button", { name: channelLabels[3] });

    await expect(group).toHaveAttribute("aria-expanded", "false");
    await expect(child).toHaveCount(0);
    await expect(single).toBeVisible();
    const before = await group.boundingBox();
    if (colorScheme === "dark") {
      await page.screenshot({
        path: info.outputPath("recording-collapsed.png"),
      });
    }

    await group.press("Space");
    await expect(group).toHaveAttribute("aria-expanded", "true");
    await expect(child.getByLabel("Private")).toBeVisible();
    await expect(log.getByRole("button")).toHaveText([
      channelCount,
      ...channelLabels,
    ]);
    const after = await group.boundingBox();
    expect(after?.y).toBe(before?.y);
    expect(after?.height).toBe(before?.height);

    await child.click();
    const pane = page.getByRole("complementary", { name: "Event" });
    await expect(
      pane.getByRole("heading", { name: "Started recording #project-orbit" })
    ).toBeVisible();
    await expect(pane.getByText("CEXAMPLE1")).toBeVisible();
    if (colorScheme === "dark") {
      await page.screenshot({
        path: info.outputPath("recording-expanded.png"),
      });
    }

    await group.click();
    await expect(group).toHaveAttribute("aria-expanded", "false");
    await expect(child).toHaveCount(0);
    await expect(single).toBeVisible();
  });
}
