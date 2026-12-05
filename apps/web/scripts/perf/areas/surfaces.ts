import type { Page } from "@playwright/test";
import {
  CHAT_SIDEBAR,
  closeMenu,
  conversationTab,
  DESIGN,
  type Interaction,
  open,
  openConversation,
  STEP_MS,
  settle,
} from "../scenarios";

const PILOT_PLAN = /Pilot plan/;
const TRACKER = /Q4 launch tracker/;
const MESSAGES = /^Messages$/;
const FILES = /^Files$/;
const CANVAS = { selector: "h1", text: "Northwind pilot plan" } as const;
const CANVAS_TITLE = "[contenteditable] h1";
const TABLE = "table[aria-label='Q4 launch tracker']";
const FIRST_TASK = "Credit balance on pilot dashboard";
const FILES_NAV = "nav[aria-label=Files]";
const PDF = "Harbor PM — call notes.pdf";
const DOCS_FOLDER = "Launch docs";
const FIRST_DOC = "Pricing notes";
const SECOND_DOC = "Launch brief";
const DOC_TITLE = "[aria-label='Document editor'] h1";

const DOCUMENTS = [
  { name: DOCS_FOLDER, kind: "folder", parent: null, markdown: undefined },
  {
    name: SECOND_DOC,
    kind: "file",
    parent: DOCS_FOLDER,
    markdown: `# ${SECOND_DOC}\n\nWhat ships on launch day, who owns each step and how we roll back.\n\n## Checklist\n\n- [x] Pricing page copy\n- [ ] Billing migration dry run\n- [ ] Status page post`,
  },
  {
    name: FIRST_DOC,
    kind: "file",
    parent: null,
    markdown: `# ${FIRST_DOC}\n\nCredits replace seats for the Northwind pilot. One credit is one API call.\n\n| Plan | Credits | Price |\n| --- | --- | --- |\n| Starter | 10k | $49 |\n| Growth | 100k | $399 |`,
  },
] as const;

const seedDocuments = async (page: Page) => {
  await page.goto("/w/files", { timeout: STEP_MS });
  return page.evaluate(async (documents) => {
    const listed = await fetch("/v1/documents");
    if (!listed.ok) {
      return `listing documents failed: ${listed.status}`;
    }
    const { nodes: existing } = (await listed.json()) as {
      readonly nodes: readonly {
        readonly id: string;
        readonly name: string;
      }[];
    };
    const ids = new Map(existing.map((node) => [node.name, node.id]));
    for (const document of documents) {
      if (ids.has(document.name)) {
        continue;
      }
      const response = await fetch("/v1/documents", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          parentId:
            document.parent === null
              ? null
              : (ids.get(document.parent) ?? null),
          name: document.name,
          kind: document.kind,
          ...(document.markdown === undefined
            ? {}
            : { markdown: document.markdown }),
        }),
      });
      if (!response.ok) {
        return `creating ${document.name} failed: ${response.status}`;
      }
      const node = (await response.json()) as { readonly id: string };
      ids.set(document.name, node.id);
    }
    return null;
  }, DOCUMENTS);
};

const openDesign = async (page: Page) => {
  await open(page, "/w/chat", CHAT_SIDEBAR);
  await openConversation(page, DESIGN);
};

const showTab = async (page: Page, name: RegExp, ready: string) => {
  await conversationTab(page, name).click({ timeout: STEP_MS });
  await page.locator(ready).first().waitFor({ timeout: STEP_MS });
  await settle(page);
};

const openTracker = async (page: Page) => {
  await openDesign(page);
  await showTab(page, TRACKER, TABLE);
};

const openCanvas = async (page: Page) => {
  await openDesign(page);
  await conversationTab(page, PILOT_PLAN).click({ timeout: STEP_MS });
  await page
    .locator(CANVAS.selector, { hasText: CANVAS.text })
    .first()
    .waitFor({ timeout: STEP_MS });
  await settle(page);
};

const taskRow = (page: Page, title: string) =>
  page.locator(`${TABLE} tr`, { hasText: title });

const fileRow = (page: Page, name: string) =>
  page
    .getByRole("complementary", { name: "Files navigation" })
    .getByRole("button", { name, exact: true });

const openDocument = async (page: Page, name: string) => {
  await open(page, "/w/files", "[aria-label='Files navigation']");
  await fileRow(page, name).click({ timeout: STEP_MS });
  await page
    .locator(DOC_TITLE, { hasText: name })
    .waitFor({ timeout: STEP_MS });
  await settle(page);
};

const closeBlankTab = async (page: Page) => {
  await page
    .getByRole("navigation", { name: "Open tabs" })
    .getByRole("button", { name: "Close New tab" })
    .first()
    .click({ timeout: STEP_MS });
};

export const SURFACES: readonly Interaction[] = [
  {
    name: "list tab open",
    setup: openDesign,
    act: (page) => conversationTab(page, TRACKER).click({ timeout: STEP_MS }),
    target: { selector: TABLE, text: FIRST_TASK },
  },
  {
    name: "list tab reopen",
    setup: async (page) => {
      await openTracker(page);
      await showTab(page, MESSAGES, "article");
    },
    act: (page) => conversationTab(page, TRACKER).click({ timeout: STEP_MS }),
    target: { selector: TABLE, text: FIRST_TASK },
  },
  {
    name: "list toggle item",
    setup: openTracker,
    act: (page) =>
      taskRow(page, FIRST_TASK)
        .getByRole("button", { name: "Mark done" })
        .click({ timeout: STEP_MS }),
    target: { selector: "[aria-label='Mark not done']" },
    cleanup: async (page) => {
      await taskRow(page, FIRST_TASK)
        .getByRole("button", { name: "Mark not done" })
        .click({ timeout: STEP_MS });
      await settle(page);
    },
  },
  {
    name: "list add item",
    setup: async (page) => {
      await openTracker(page);
      await page
        .getByRole("button", { name: "New item" })
        .first()
        .click({ timeout: STEP_MS });
      await page
        .getByPlaceholder("Name the item, then press Enter")
        .fill("Perf launch item", { timeout: STEP_MS });
    },
    act: (page) => page.keyboard.press("Enter"),
    target: { selector: TABLE },
  },
  {
    name: "canvas → list → canvas",
    setup: async (page) => {
      await openCanvas(page);
      await showTab(page, TRACKER, TABLE);
    },
    act: (page) =>
      conversationTab(page, PILOT_PLAN).click({ timeout: STEP_MS }),
    target: CANVAS,
  },
  {
    name: "canvas keystroke",
    setup: async (page) => {
      await openCanvas(page);
      await page.locator(CANVAS_TITLE).first().click({ timeout: STEP_MS });
      await page.keyboard.press("End");
    },
    act: (page) => page.keyboard.press("s"),
    target: { selector: CANVAS_TITLE },
    cleanup: async (page) => {
      await page.keyboard.press("Backspace");
      await settle(page);
    },
  },
  {
    name: "files tab open",
    setup: openDesign,
    act: (page) => conversationTab(page, FILES).click({ timeout: STEP_MS }),
    target: { selector: `${FILES_NAV} h2`, text: "All files" },
  },
  {
    name: "files tab select file",
    setup: async (page) => {
      await openDesign(page);
      await showTab(page, FILES, FILES_NAV);
    },
    act: (page) =>
      page
        .locator(FILES_NAV)
        .getByRole("button", { name: PDF })
        .click({ timeout: STEP_MS }),
    target: { selector: `[aria-label='Preview of ${PDF}']` },
  },
  {
    name: "bookmark folder open",
    setup: openDesign,
    act: (page) =>
      page
        .getByRole("button", { name: "Northwind docs" })
        .click({ timeout: STEP_MS }),
    target: { selector: "[role=menu]", text: "Signed contract" },
    cleanup: closeMenu,
  },
  {
    name: "files page open document",
    seeded: seedDocuments,
    setup: (page) => open(page, "/w/files", "[aria-label='Files navigation']"),
    act: (page) => fileRow(page, FIRST_DOC).click({ timeout: STEP_MS }),
    target: { selector: DOC_TITLE, text: FIRST_DOC },
  },
  {
    name: "files page switch document",
    seeded: seedDocuments,
    setup: (page) => openDocument(page, FIRST_DOC),
    act: (page) => fileRow(page, SECOND_DOC).click({ timeout: STEP_MS }),
    target: { selector: DOC_TITLE, text: SECOND_DOC },
  },
  {
    name: "files page switch back (seen before)",
    seeded: seedDocuments,
    setup: async (page) => {
      await openDocument(page, FIRST_DOC);
      await fileRow(page, SECOND_DOC).click({ timeout: STEP_MS });
      await page
        .locator(DOC_TITLE, { hasText: SECOND_DOC })
        .waitFor({ timeout: STEP_MS });
      await settle(page);
    },
    act: (page) => fileRow(page, FIRST_DOC).click({ timeout: STEP_MS }),
    target: { selector: DOC_TITLE, text: FIRST_DOC },
  },
  {
    name: "files tree collapse folder",
    seeded: seedDocuments,
    setup: (page) => open(page, "/w/files", "[aria-label='Files navigation']"),
    act: (page) => fileRow(page, DOCS_FOLDER).click({ timeout: STEP_MS }),
    target: {
      selector: "[aria-label='Files navigation'] [aria-expanded=false]",
    },
    cleanup: (page) => fileRow(page, DOCS_FOLDER).click({ timeout: STEP_MS }),
  },
  {
    name: "new tab page",
    setup: (page) => open(page, "/w/chat", CHAT_SIDEBAR),
    act: (page) =>
      page.getByRole("button", { name: "New tab" }).click({ timeout: STEP_MS }),
    target: { selector: "[data-design=new-tab]" },
    cleanup: closeBlankTab,
  },
];
