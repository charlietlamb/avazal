import { mkdirSync } from "node:fs";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { CHAT_STATE, conversationHref, openChat, prepareChat } from "../chat";

const SHOTS = process.env.SQUASH_SHOTS ?? "";
const PANES_KEY = "avazal:panes:v2";
const MIN_PANE_WIDTH = 280;
const SQUEEZED = 0.0001;

test.use({
  storageState: CHAT_STATE,
  colorScheme: "dark",
  viewport: { width: 1440, height: 900 },
});

test.beforeAll(async ({ browser }) => {
  await prepareChat(browser);
  if (SHOTS) {
    mkdirSync(SHOTS, { recursive: true });
  }
});

interface Surface {
  readonly href: (page: Page) => Promise<string>;
  readonly name: string;
}

const fixed = (name: string, href: string): Surface => ({
  name,
  href: () => Promise.resolve(href),
});

const conversation = (name: string): Surface => ({
  name: `chat-${name}`,
  href: (page) => conversationHref(page, name),
});

const linkHref = async (link: Locator) => {
  const target = link.first();
  await expect(target).toBeVisible({ timeout: 30_000 });
  return (await target.getAttribute("href")) ?? "";
};

const chatThread: Surface = {
  name: "chat-thread",
  href: async (page) => {
    await openChat(page, await conversationHref(page, "design"));
    return linkHref(page.getByRole("link", { name: "3 replies" }));
  },
};

const emailThread: Surface = {
  name: "email-thread",
  href: async (page) => {
    await page.goto("/w/inbox");
    return linkHref(page.getByLabel("Threads").getByRole("link"));
  },
};

const SURFACES: readonly Surface[] = [
  conversation("design"),
  conversation("eng"),
  conversation("general"),
  chatThread,
  emailThread,
  fixed("activity", "/w/chat"),
  fixed("inbox", "/w/inbox"),
  fixed("home", "/w"),
  fixed("files", "/w/files"),
];

const seedPanes = async (page: Page, hrefs: readonly string[]) => {
  await page.evaluate(
    ([key, list, squeezed]) => {
      const state = JSON.parse(localStorage.getItem(key) ?? "{}");
      const tab = state.tab ?? "window";
      const columns = (list as string[]).map((href, index) => ({
        id: `col-${index}`,
        size: index === 0 ? (squeezed as number) : 1,
        panes: [{ id: `pane-${index}`, href }],
      }));
      localStorage.setItem(
        key,
        JSON.stringify({ tab, layouts: { [tab]: { columns } } })
      );
    },
    [PANES_KEY, hrefs, SQUEEZED] as const
  );
  await page.reload();
};

interface Finding {
  readonly detail: string;
  readonly kind: "clipped" | "overflow" | "overlap" | "wrap";
}

const paneSelector = (id: string) => `[data-pane-surface="${id}"]`;

const collectFindings = (page: Page, selector: string) =>
  page.evaluate((cardSelector): Finding[] => {
    const card = document.querySelector(cardSelector);
    if (card === null) {
      return [{ kind: "overflow", detail: `${cardSelector} missing` }];
    }
    const cardBox = card.getBoundingClientRect();
    const name = (element: Element) =>
      `${element.tagName.toLowerCase()}[${(element.getAttribute("aria-label") ?? element.textContent ?? "").trim().slice(0, 40)}]`;
    const shown = (element: Element) => {
      const box = element.getBoundingClientRect();
      return (
        box.width > 0 &&
        box.height > 0 &&
        getComputedStyle(element).visibility !== "hidden"
      );
    };
    const clipperOf = (element: Element) => {
      for (
        let parent = element.parentElement;
        parent !== null;
        parent = parent.parentElement
      ) {
        if (
          parent === card ||
          getComputedStyle(parent).overflowX !== "visible"
        ) {
          return parent;
        }
      }
      return card;
    };
    const scrolls = (element: Element) => {
      const { overflowX, overflowY } = getComputedStyle(clipperOf(element));
      return (
        ["auto", "scroll"].includes(overflowX) &&
        !["auto", "scroll"].includes(overflowY)
      );
    };
    const clipped = (element: Element) => clipperOf(element) !== card;
    const rows = [
      ...card.querySelectorAll(
        "[data-pane-drag], [role=tablist], [data-pane-links], [data-chip-row]"
      ),
    ];
    const findings: Finding[] = [];
    const labelled = card.querySelectorAll(
      "button, [role=tab], [role=option], [data-slot=badge]"
    );
    const textual = new Set([
      ...rows.flatMap((row) => [...row.querySelectorAll("*")]),
      ...labelled,
    ]);
    for (const leaf of textual) {
      if (!shown(leaf) || leaf.closest("svg") !== null || scrolls(leaf)) {
        continue;
      }
      const wraps = [...leaf.childNodes].some((node) => {
        if (node.nodeType !== Node.TEXT_NODE || !node.textContent?.trim()) {
          return false;
        }
        const range = document.createRange();
        range.selectNodeContents(node);
        const tops = [...range.getClientRects()]
          .filter((rect) => rect.width > 0)
          .map((rect) => rect.top);
        return Math.max(...tops) - Math.min(...tops) > 4;
      });
      if (wraps) {
        findings.push({ kind: "wrap", detail: name(leaf) });
      }
      const edge = clipperOf(leaf).getBoundingClientRect();
      if (
        (leaf.textContent ?? "").trim() !== "" &&
        leaf.getBoundingClientRect().right > edge.right + 1
      ) {
        findings.push({ kind: "clipped", detail: name(leaf) });
      }
    }
    for (const row of rows) {
      for (const parent of new Set([row, ...row.querySelectorAll("*")])) {
        const children = [...parent.children].filter(
          (child) =>
            shown(child) &&
            getComputedStyle(child).position !== "absolute" &&
            (child.matches("a, button, [role=tab], [role=button]") ||
              (child.textContent ?? "").trim() !== "")
        );
        for (let a = 0; a < children.length; a++) {
          for (let b = a + 1; b < children.length; b++) {
            const one = children[a].getBoundingClientRect();
            const two = children[b].getBoundingClientRect();
            const across =
              Math.min(one.right, two.right) - Math.max(one.left, two.left);
            const down =
              Math.min(one.bottom, two.bottom) - Math.max(one.top, two.top);
            if (across > 1.5 && down > 1.5) {
              findings.push({
                kind: "overlap",
                detail: `${name(children[a])} x ${name(children[b])}`,
              });
            }
          }
        }
      }
    }
    for (const element of card.querySelectorAll("*")) {
      if (!shown(element) || clipped(element)) {
        continue;
      }
      const box = element.getBoundingClientRect();
      if (
        getComputedStyle(element).position !== "fixed" &&
        (box.right > cardBox.right + 1 || box.left < cardBox.left - 1)
      ) {
        findings.push({ kind: "overflow", detail: name(element) });
      }
    }
    return findings;
  }, selector);

for (const surface of SURFACES) {
  test(`${surface.name} stays clean squeezed to the minimum pane width`, async ({
    page,
  }) => {
    await openChat(page);
    await seedPanes(page, [await surface.href(page)]);
    const pane = page.locator(paneSelector("pane-0"));
    await expect(pane).toBeVisible({ timeout: 30_000 });
    await page.waitForTimeout(1500);
    const width = (await pane.boundingBox())?.width ?? 0;
    expect(width).toBeGreaterThanOrEqual(MIN_PANE_WIDTH - 1);
    expect(width).toBeLessThan(MIN_PANE_WIDTH + 80);
    if (SHOTS) {
      await page.screenshot({ path: `${SHOTS}/${surface.name}.png` });
    }
    expect(await collectFindings(page, paneSelector("pane-0"))).toEqual([]);
  });
}
