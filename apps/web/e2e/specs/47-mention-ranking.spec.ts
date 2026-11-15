import { expect, type Locator, type Page, test } from "@playwright/test";
import {
  CHAT_STATE,
  chatSidebar,
  composer,
  message,
  openChat,
  prepareChat,
  threadPane,
} from "../chat";

test.use({ storageState: CHAT_STATE });

test.beforeAll(async ({ browser }) => {
  await prepareChat(browser);
});

interface Case {
  readonly detail?: readonly [string, string];
  readonly empty?: true;
  readonly excludes?: readonly string[];
  readonly first?: string;
  readonly includes?: readonly string[];
  readonly name: string;
  readonly query: string;
  readonly sections?: readonly string[];
  readonly theme?: "dark";
  readonly top?: readonly string[];
  readonly where: string;
}

const SECTIONS = ["People", "Groups", "Channels", "Agent runs"];

const CASES: readonly Case[] = [
  {
    name: "01 browse in #general opens on people you talk to",
    where: "general",
    query: "",
    first: "Maya Chen",
    sections: ["People"],
  },
  {
    name: "02 browse in #leadership lists its members first",
    where: "leadership",
    query: "",
    top: ["Sarah Kim", "Tom Becker", "Charlie Lamb"],
    excludes: ["here", "channel"],
  },
  {
    name: "03 browse in a DM leads with the other person",
    where: "Maya Chen",
    query: "",
    first: "Maya Chen",
  },
  {
    name: "04 browse in a group DM leads with its members",
    where: "Maya, Daniel, Priya",
    query: "",
    top: ["Maya Chen", "Daniel Ortiz", "Priya Raman", "Charlie Lamb"],
  },
  {
    name: "05 prefix ma finds Maya",
    where: "general",
    query: "ma",
    first: "Maya Chen",
  },
  {
    name: "06 exact first name",
    where: "general",
    query: "maya",
    first: "Maya Chen",
    excludes: ["Priya Raman"],
  },
  {
    name: "07 exact full name",
    where: "general",
    query: "maya chen",
    first: "Maya Chen",
  },
  {
    name: "08 initials mc",
    where: "general",
    query: "mc",
    first: "Maya Chen",
  },
  {
    name: "09 last name chen",
    where: "general",
    query: "chen",
    first: "Maya Chen",
  },
  {
    name: "10 last name ortiz",
    where: "eng",
    query: "ortiz",
    first: "Daniel Ortiz",
  },
  {
    name: "11 prefix pri",
    where: "design",
    query: "pri",
    first: "Priya Raman",
  },
  {
    name: "12 prefix dan",
    where: "eng",
    query: "dan",
    first: "Daniel Ortiz",
  },
  {
    name: "13 prefix beats infix: an finds Ana, not Daniel",
    where: "general",
    query: "an",
    first: "Ana Ruiz",
    excludes: ["Daniel Ortiz"],
  },
  {
    name: "14 infix fallback ya when nothing starts with it",
    where: "general",
    query: "ya",
    includes: ["Maya Chen", "Priya Raman"],
  },
  {
    name: "15 infix fallback aya narrows to Maya",
    where: "general",
    query: "aya",
    first: "Maya Chen",
    excludes: ["Priya Raman"],
  },
  {
    name: "16 one letter in #leadership lists people, not email",
    where: "leadership",
    query: "a",
    top: ["Autumn Billing", "Ana Ruiz"],
    sections: ["People"],
  },
  {
    name: "17 external guest outside the channel is labelled",
    where: "leadership",
    query: "ana",
    first: "Ana Ruiz",
    detail: ["Ana Ruiz", "Not in channel"],
  },
  {
    name: "18 external guest inside the shared channel",
    where: "ext-northwind",
    query: "ana",
    first: "Ana Ruiz",
    detail: ["Ana Ruiz", "Northwind"],
  },
  {
    name: "19 partner contact shows their org",
    where: "ext-stripe",
    query: "lena",
    first: "Lena Fischer",
    detail: ["Lena Fischer", "Stripe"],
  },
  {
    name: "20 partner contact James Park",
    where: "general",
    query: "james",
    first: "James Park",
  },
  {
    name: "21 partner contact by last name khalil",
    where: "general",
    query: "khalil",
    first: "Noor Khalil",
  },
  {
    name: "22 app GitHub",
    where: "eng",
    query: "git",
    first: "GitHub",
  },
  {
    name: "23 app Autumn Billing",
    where: "billing-approvals",
    query: "autumn",
    first: "Autumn Billing",
  },
  {
    name: "24 Slackbot",
    where: "general",
    query: "slackb",
    first: "Slackbot",
  },
  {
    name: "25 yourself by name",
    where: "general",
    query: "charlie",
    first: "Charlie Lamb",
  },
  {
    name: "26 group handle oncall",
    where: "eng",
    query: "oncall",
    first: "oncall",
    sections: ["Groups"],
  },
  {
    name: "27 group by name engineering",
    where: "eng",
    query: "engineering",
    first: "eng",
  },
  {
    name: "28 design matches a group and a channel",
    where: "general",
    query: "design",
    includes: ["design-team", "design"],
    sections: ["Groups", "Channels"],
  },
  {
    name: "29 eng ranks the group and channel sections",
    where: "general",
    query: "eng",
    includes: ["eng"],
    sections: ["Groups", "Channels"],
  },
  {
    name: "30 channel by word billing",
    where: "general",
    query: "billing",
    includes: ["billing-approvals"],
  },
  {
    name: "31 channel prefix cust",
    where: "general",
    query: "cust",
    first: "customers",
    sections: ["Channels"],
  },
  {
    name: "32 exact @here broadcast",
    where: "general",
    query: "here",
    first: "here",
  },
  {
    name: "33 exact @channel broadcast",
    where: "general",
    query: "channel",
    includes: ["channel"],
  },
  {
    name: "34 partial he does not offer @here",
    where: "general",
    query: "he",
    excludes: ["here"],
  },
  {
    name: "35 nothing matches",
    where: "general",
    query: "zzzz",
    empty: true,
  },
  {
    name: "36 dark theme ranking",
    where: "design",
    query: "p",
    first: "Priya Raman",
    theme: "dark",
  },
];

const options = (page: Page) => page.getByRole("listbox").getByRole("option");

const PAD = 24;
const NOTHING = /^Nobody or nothing called/;
const LOW_RANK = 5;

const openConversation = async (page: Page, where: string) => {
  await openChat(page);
  await chatSidebar(page)
    .getByRole("link")
    .filter({ has: page.getByText(where, { exact: true }) })
    .first()
    .click();
  const input = composer(
    page,
    where.includes(" ") ? `Message ${where}` : `Message #${where}`
  );
  await expect(input).toBeVisible();
  return input;
};

const shot = async (page: Page, anchor: Locator, name: string) => {
  const panel = page.getByRole("listbox").or(page.getByText(NOTHING)).first();
  const parts = (await panel.isVisible()) ? [anchor, panel] : [anchor];
  const boxes = (
    await Promise.all(parts.map((part) => part.boundingBox()))
  ).filter((box) => box !== null);
  const left = Math.min(...boxes.map((box) => box.x)) - PAD;
  const top = Math.min(...boxes.map((box) => box.y)) - PAD;
  const right = Math.max(...boxes.map((box) => box.x + box.width)) + PAD;
  const bottom = Math.max(...boxes.map((box) => box.y + box.height)) + PAD;
  await page.screenshot({
    path: test.info().outputPath(`${name}.png`),
    clip: {
      x: Math.max(0, left),
      y: Math.max(0, top),
      width: right - Math.max(0, left),
      height: bottom - Math.max(0, top),
    },
  });
};

const ranked = async (page: Page) =>
  (await options(page).allInnerTexts()).map(
    (text) =>
      text
        .split("\n")
        .map((line) => line.trim())
        .find((line) => line.length > 1) ?? ""
  );

const at = (order: readonly string[], name: string) => order.indexOf(name);

const typed = async (page: Page, input: Locator, query: string) => {
  await input.click();
  await page.keyboard.type(`@${query}`);
};

for (const scenario of CASES) {
  test(`mention ranking ${scenario.name}`, async ({ page }) => {
    if (scenario.theme) {
      await page.addInitScript(
        (value) => localStorage.setItem("theme", value),
        scenario.theme
      );
    }
    const input = await openConversation(page, scenario.where);
    await typed(page, input, scenario.query);
    if (scenario.empty) {
      await expect(
        page.getByText(`Nobody or nothing called “${scenario.query}”`)
      ).toBeVisible();
      await shot(page, input, scenario.name);
      return;
    }
    await expect(options(page).first()).toBeVisible();
    if (scenario.first) {
      await expect(options(page).first()).toContainText(scenario.first);
    }
    await shot(page, input, scenario.name);
    const order = await ranked(page);
    if (scenario.top) {
      expect(order.slice(0, scenario.top.length).toSorted()).toEqual(
        [...scenario.top].toSorted()
      );
    }
    for (const name of scenario.includes ?? []) {
      expect(order, name).toContain(name);
    }
    for (const name of scenario.excludes ?? []) {
      expect(order, name).not.toContain(name);
    }
    if (scenario.detail) {
      const [name, detail] = scenario.detail;
      await expect(
        options(page).filter({ hasText: name }).first()
      ).toContainText(detail);
    }
    if (scenario.sections) {
      const text = await page.getByRole("listbox").innerText();
      const found = SECTIONS.filter((label) =>
        text.split("\n").includes(label)
      );
      expect(found.slice(0, scenario.sections.length)).toEqual([
        ...scenario.sections,
      ]);
    }
  });
}

test("mention ranking 37 thread speakers lead in the thread composer", async ({
  page,
}) => {
  await openConversation(page, "design");
  const root = message(page, "Northwind signed page is live");
  await root.hover();
  await root.getByRole("link", { name: "Reply to thread" }).click();
  const reply = threadPane(page).getByRole("textbox", { name: "Reply…" });
  await typed(page, reply, "");
  await expect(options(page).first()).toBeVisible();
  await shot(page, reply, "37 thread speakers lead in the thread composer");
  expect((await ranked(page)).slice(0, 3).toSorted()).toEqual(
    ["Daniel Ortiz", "Maya Chen", "Priya Raman"].toSorted()
  );
});

test("mention ranking 38 enter inserts the top match as a mention", async ({
  page,
}) => {
  const input = await openConversation(page, "general");
  await typed(page, input, "mc");
  await expect(options(page).first()).toContainText("Maya Chen");
  await page.keyboard.press("Enter");
  await expect(
    input.locator("[data-token=MemberMention][data-value=U0MAYA]")
  ).toHaveText("@Maya Chen");
  await shot(page, input, "38 enter inserts the top match as a mention");
});

test("mention ranking 39 arrow keys choose a lower match", async ({ page }) => {
  const input = await openConversation(page, "general");
  await typed(page, input, "ya");
  await expect(options(page)).toHaveCount(2);
  const second = (await ranked(page))[1] ?? "";
  await page.keyboard.press("ArrowDown");
  await shot(page, input, "39a arrow keys highlight a lower match");
  await page.keyboard.press("Enter");
  await expect(input.locator("[data-token=MemberMention]")).toHaveText(
    `@${second}`
  );
  await shot(page, input, "39b arrow keys choose a lower match");
});

test("mention ranking 40 a chosen person rises next time", async ({ page }) => {
  const input = await openConversation(page, "general");
  await typed(page, input, "");
  await expect(options(page).first()).toBeVisible();
  const order = await ranked(page);
  const lowest = order[LOW_RANK] ?? "";
  await shot(page, input, "40a before choosing the sixth person");
  await page.keyboard.press("Backspace");
  await typed(page, input, lowest.split(" ")[0]?.toLowerCase() ?? "");
  await page.keyboard.press("Enter");
  await page.keyboard.type(" ");
  await typed(page, input, "");
  await expect(options(page).first()).toBeVisible();
  const after = at(await ranked(page), lowest);
  await shot(page, input, "40b a chosen person rises next time");
  expect(after).toBeGreaterThanOrEqual(0);
  expect(after).toBeLessThan(LOW_RANK);
});

test("mention ranking 41 # still lists channels", async ({ page }) => {
  const input = await openConversation(page, "general");
  await input.click();
  await page.keyboard.type("#des");
  await expect(options(page).first()).toContainText("design");
  await shot(page, input, "41 hash still lists channels");
});
