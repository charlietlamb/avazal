import { expect, type Page, test } from "@playwright/test";

const SCENE = "/dev/chat?state=types&conversation=chcv_c0types";
const HYDRATED_MS = 1000;
const ALL_ROWS = 10;
const FALLBACK = "can't show yet";
const MAYA_PROFILE = /profile=U0MAYA/;
const ANY_HREF = /./;
const LONG_PLAN = "does that mean they got refunded?";
const VISIT_CLAUDE = /Visit Claude/;

const STREAM_STEP_PX = 400;
const SCENE_LOAD_MS = 30_000;

const message = (page: Page, text: string) =>
  page.locator("[data-message]", { hasText: text }).first();

const reveal = async (page: Page, text: string) => {
  const found = await page
    .locator("[data-message]")
    .first()
    .evaluate(
      async (element, { step, wanted }) => {
        const stream = element.closest(".overflow-y-auto");
        if (stream === null) {
          return false;
        }
        const frame = () =>
          new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
        const rendered = () =>
          [...document.querySelectorAll("[data-message]")].some((row) =>
            row.textContent?.includes(wanted)
          );
        stream.scrollTo({ top: stream.scrollHeight });
        await frame();
        while (!rendered() && stream.scrollTop > 0) {
          stream.scrollBy({ top: -step });
          await frame();
          await frame();
        }
        return rendered();
      },
      { step: STREAM_STEP_PX, wanted: text }
    );
  expect(found, `message "${text}" in the stream`).toBe(true);
  const row = message(page, text);
  await row.scrollIntoViewIfNeeded();
  return row;
};

const openScene = async (page: Page, anchor = "Refund request · Northwind") => {
  await page.goto(SCENE);
  await expect(page.locator("[data-message]").first()).toBeVisible({
    timeout: SCENE_LOAD_MS,
  });
  await expect(await reveal(page, anchor)).toBeVisible();
  await page.waitForTimeout(HYDRATED_MS);
};

test("known message types never fall back to the unknown block row", async ({
  page,
}) => {
  await openScene(page);
  for (const text of [
    "Weekly revenue · 19–25 Oct",
    "BIL-212 Hide proration for annual plans",
    "Heads up:",
    "MRR, last 12 weeks",
    "Top accounts by usage this week:",
    "Cycle 42 summary",
    "Walkthrough: new refund approvals",
    "October close checklist",
    "Refund policy sync",
    "Month-end checklist",
    "Expense request",
    "#418 Hide proration for annual plans",
    "#5864 · chore(deps): bump decode-uri-component to 0.5.1",
    "BIL-221 Invoice PDF shows the wrong tax rate",
  ]) {
    const row = await reveal(page, text);
    await expect(row).toBeVisible();
    await expect(row).not.toContainText(FALLBACK);
  }
  await expect(await reveal(page, "Task card")).toContainText(
    `A task card block Avazal ${FALLBACK}`
  );
  await expect(page.getByText(FALLBACK)).toHaveCount(1);
});

test("a Slack work object shows its fields and actions instead of an empty card", async ({
  page,
}) => {
  await openScene(page);
  const row = await reveal(page, "#5864 · chore(deps)");
  const card = row.getByTestId("work-object-card");
  await expect(card).toContainText("Pull request in Capy");
  for (const text of [
    "Status",
    "Ready",
    "Created by",
    "Updated",
    "Checks",
    "Passed",
    "Changes",
    "+11 −6",
    "2 days ago",
    "As of",
  ]) {
    await expect(card).toContainText(text);
  }
  await expect(
    card.getByRole("link", { name: "Open in Capy" })
  ).toHaveAttribute("href", "https://capy.ai");
  await expect(card.getByText("Merge", { exact: true })).toBeVisible();
  await expect(card.locator("[data-member-link]")).toHaveCount(1);
  await expect(card.locator('img[src="/dev/logos/capy.png"]')).toBeVisible();
  await expect(row.getByText("Capy", { exact: true }).first()).toBeVisible();
});

test("a rich_text block mixed with other blocks keeps its own text in order", async ({
  page,
}) => {
  await openScene(page);
  const row = await reveal(page, "Heads up:");
  await expect(row).toContainText(
    "Heads up: the October close starts Monday.Finance needs every open refund approved by Friday"
  );
  await expect(row.getByRole("button", { name: "Acknowledge" })).toBeVisible();
});

test("a table under a page of rows shows them all without a pager", async ({
  page,
}) => {
  await openScene(page, "Top accounts by usage this week:");
  const table = page.locator("[data-rich-table]");
  await expect(table.locator("tbody tr")).toHaveCount(ALL_ROWS);
  await expect(table).toContainText("Granite AI");
  await expect(table.getByRole("button", { name: "Next" })).toHaveCount(0);
});

test("code blocks are highlighted and copyable", async ({ page }) => {
  await openScene(page);
  const block = (await reveal(page, "The retry was swallowing"))
    .locator("[data-code-block]")
    .first();
  await expect(block).toContainText("ts");
  await expect(block.locator("[data-tone=keyword]").first()).toHaveText(
    "const"
  );
  await expect(block.locator("[data-tone=string]").first()).toHaveText(
    '"200 millis"'
  );
  await expect(block.getByRole("button", { name: "Copy" })).toBeVisible();
});

test("unlabelled code blocks only highlight code", async ({ page }) => {
  await openScene(page);
  const blocks = (await reveal(page, "The retry was swallowing")).locator(
    "[data-code-block]"
  );
  const prose = blocks.filter({ hasText: "Quick call on your Dec 3" });
  const sql = blocks.filter({ hasText: "SELECT id, email FROM users" });
  await expect(sql.locator("[data-tone=keyword]").first()).toHaveText("SELECT");
  await expect(prose.locator("[data-tone]")).toHaveCount(0);
});

test("the overflow menu opens with its options", async ({ page }) => {
  await openScene(page);
  const row = await reveal(page, "Refund request · Northwind");
  await expect(async () => {
    await row.getByRole("button", { name: "More actions" }).first().click();
    await expect(
      page.getByRole("menuitem", { name: "Partial refund…" })
    ).toBeVisible({ timeout: HYDRATED_MS });
  }).toPass();
  await expect(
    page.getByRole("menuitem", { name: "Escalate to finance" })
  ).toBeVisible();
  await expect(
    page.getByRole("menuitem", { name: "Open in Stripe" })
  ).toBeVisible();
});

test("a confirm object asks before the action runs", async ({ page }) => {
  await openScene(page);
  const dialog = page.getByRole("dialog");
  await expect(async () => {
    await (await reveal(page, "Refund request · Northwind"))
      .getByRole("button", { name: "Deny" })
      .click();
    await expect(dialog).toBeVisible({ timeout: HYDRATED_MS });
  }).toPass();
  await expect(dialog).toContainText("Deny this refund?");
  await expect(dialog).toContainText(
    "Northwind Ltd gets an email that the refund was declined."
  );
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
});

test("a running action dims its buttons and a failed one says so", async ({
  page,
}) => {
  await openScene(page);
  const deploy = await reveal(page, "Deploy approval");
  await expect(async () => {
    await deploy.getByRole("button", { name: "Approve deploy" }).click();
    await expect(deploy.locator("[aria-busy=true]")).toHaveCount(1, {
      timeout: HYDRATED_MS,
    });
  }).toPass();
  await expect(deploy.getByRole("button", { name: "Reject" })).toBeDisabled();
  const overage = await reveal(page, "Overage on Acme Corp");
  await overage.getByRole("button", { name: "Raise limit" }).click();
  await expect(overage).toContainText(
    "Brindle Billing didn't respond. Try again."
  );
});

test("mentions, author names and avatars link to profiles", async ({
  page,
}) => {
  await openScene(page);
  const row = await reveal(page, "can you sanity check the refund flow");
  await expect(row.getByRole("link", { name: "@Maya Chen" })).toHaveAttribute(
    "href",
    MAYA_PROFILE
  );
  await expect(row.locator("[data-member-link=U0DANIEL]")).toHaveCount(2);
  await expect(
    row.getByRole("link", { name: "#billing-approvals" })
  ).toBeVisible();
  await expect(row.getByRole("button", { name: "@design-team" })).toBeVisible();
  await expect(row.getByText("@here")).not.toHaveAttribute("href", ANY_HREF);
});

const MEDIA_MIN_PX = 64;

const mediaBoxes = async (page: Page, state: "types" | "image-error") => {
  await page.goto(`/dev/chat?state=${state}&conversation=chcv_c0types`);
  await expect(
    page.locator("[data-message]", { hasText: "Refund request · Northwind" })
  ).toBeVisible();
  for (const row of await page.locator("[data-message]").all()) {
    await row.scrollIntoViewIfNeeded();
  }
  await page.waitForTimeout(HYDRATED_MS);
  if (state === "image-error") {
    await expect
      .poll(() =>
        page
          .locator("[data-message] img")
          .evaluateAll(
            (images, min) =>
              images.filter(
                (image) => image.getBoundingClientRect().width >= min
              ).length,
            MEDIA_MIN_PX
          )
      )
      .toBe(0);
  }
  return page
    .locator("[data-message] img, [data-message] [data-image-unavailable]")
    .evaluateAll(
      (elements, min) =>
        elements
          .map((element) => {
            const box = element.getBoundingClientRect();
            return {
              unavailable: element.hasAttribute("data-image-unavailable"),
              size: `${Math.round(box.width)}x${Math.round(box.height)}`,
              width: box.width,
            };
          })
          .filter((entry) => entry.width >= min)
          .map(({ size, unavailable }) => ({ size, unavailable })),
      MEDIA_MIN_PX
    );
};

test("a failed image keeps its reserved box and says it is unavailable", async ({
  page,
}) => {
  const loaded = await mediaBoxes(page, "types");
  const failed = await mediaBoxes(page, "image-error");
  expect(loaded.length, "media in the fixture").toBeGreaterThan(3);
  expect(loaded.every((entry) => !entry.unavailable)).toBe(true);
  expect(failed.map((entry) => entry.size)).toEqual(
    loaded.map((entry) => entry.size)
  );
  expect(failed.every((entry) => entry.unavailable)).toBe(true);
  await expect(page.getByText("Image unavailable").first()).toBeVisible();
  const retry = page.getByRole("button", { name: "Try again" }).first();
  await retry.click();
  await expect(page.getByText("Image unavailable").first()).toBeVisible();
});

test("a long plan title wraps inside its disclosure, clear of the header", async ({
  page,
}) => {
  await page.setViewportSize({ width: 960, height: 800 });
  await openScene(page, LONG_PLAN);
  const row = await reveal(page, LONG_PLAN);
  const trigger = row.locator("[data-plan]").getByRole("button").first();
  await trigger.scrollIntoViewIfNeeded();
  const box = async (locator: typeof trigger) => {
    const found = await locator.boundingBox();
    expect(found).not.toBeNull();
    return found ?? { x: 0, y: 0, width: 0, height: 0 };
  };
  await row.screenshot({ path: test.info().outputPath("long-plan.png") });
  const header = await box(row.locator("[data-message-header]"));
  const button = await box(trigger);
  const title = await box(trigger.getByText(LONG_PLAN, { exact: false }));
  expect(title.height).toBeGreaterThan(20);
  expect(title.y).toBeGreaterThanOrEqual(header.y + header.height);
  expect(button.y).toBeGreaterThanOrEqual(header.y + header.height);
  expect(button.y).toBeLessThanOrEqual(title.y);
  expect(button.y + button.height).toBeGreaterThanOrEqual(
    title.y + title.height
  );
});

const ALERTS = [
  {
    app: "sentry",
    anchor: "AUTUMN-SERVER-H0",
    texts: ["generateV1Error(stripe.esm:Error)", "Events: 633", "Resolve"],
  },
  {
    app: "sazabi",
    anchor: "Reopened: server billing.attach: attach fails",
    texts: ["Severity", "Medium", "Component", "Copy Prompt"],
  },
  {
    app: "github",
    anchor: "#418 Hide proration for annual plans",
    texts: ["Reviewers", "mayachen", "Changes"],
  },
  {
    app: "release",
    anchor: "Blue/green swap completed",
    texts: ["Release #6250", "3/3 services confirmed", "View PR"],
  },
] as const;

for (const colorScheme of ["light", "dark"] as const) {
  test(`every app alert with fields or buttons renders in the same card (${colorScheme})`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await openScene(page);
    const looks: string[] = [];
    for (const alert of ALERTS) {
      const row = await reveal(page, alert.anchor);
      const card = row.locator("[data-app-card]");
      await expect(card).toHaveCount(1);
      for (const text of alert.texts) {
        await expect(card).toContainText(text);
      }
      await expect(row.getByText(FALLBACK)).toHaveCount(0);
      looks.push(
        await card.evaluate((element) => {
          const style = getComputedStyle(element);
          return [
            style.backgroundColor,
            style.borderRadius,
            style.boxShadow,
          ].join("|");
        })
      );
      await page.mouse.move(0, 0);
      await row.screenshot({
        path: test.info().outputPath(`${alert.app}-${colorScheme}.png`),
      });
    }
    expect(new Set(looks).size).toBe(1);
  });
}

test("no app field grid or button row is drawn outside the shared card", async ({
  page,
}) => {
  await openScene(page);
  const stray = await page
    .locator("[data-message]")
    .first()
    .evaluate(async (element, step) => {
      const stream = element.closest(".overflow-y-auto");
      if (stream === null) {
        return ["no stream"];
      }
      const frame = () =>
        new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
      const found = new Set<string>();
      const sweep = () => {
        for (const block of document.querySelectorAll("[data-app-block]")) {
          if (!block.closest("[data-app-card], [data-rich-card]")) {
            const row = block.closest("[data-message]");
            found.add(row?.textContent?.slice(0, 80) ?? "unknown row");
          }
        }
      };
      stream.scrollTo({ top: 0 });
      await frame();
      await frame();
      sweep();
      while (stream.scrollTop + stream.clientHeight < stream.scrollHeight) {
        stream.scrollBy({ top: step });
        await frame();
        await frame();
        sweep();
      }
      return [...found];
    }, STREAM_STEP_PX);
  expect(stray).toEqual([]);
});

test("a Slack document unfurl shows one title and keeps its links and overflow action", async ({
  page,
}) => {
  const title = "Monetary spend limits: short PRD for billing";
  const url = "https://claude.ai/share/example-spec";
  await openScene(page, title);
  const row = await reveal(page, title);
  const card = row.locator("[data-rich-card]");
  await expect(row.getByText(title, { exact: true })).toHaveCount(1);
  await expect(card.getByRole("link", { name: title })).toHaveAttribute(
    "href",
    url
  );
  await expect(
    card.getByRole("link", { name: "Open in Claude" })
  ).toHaveAttribute("href", url);
  await expect(
    card.getByRole("link", { name: "Doc in Claude" })
  ).toHaveAttribute("href", "https://claude.ai/");
  await expect(card.getByText("· claude.ai", { exact: true })).toBeVisible();

  await page
    .context()
    .route("https://claude.ai/", (route) =>
      route.fulfill({ body: "Claude fixture" })
    );
  await card.getByRole("button", { name: "More actions" }).click();
  const popup = page.context().waitForEvent("page");
  await page.getByRole("menuitem", { name: VISIT_CLAUDE }).click();
  await expect(await popup).toHaveURL("https://claude.ai/");
});
