import { expect, type Locator, type Page, test } from "@playwright/test";
import { makeRng, type Rng } from "../fuzz/rng";
import {
  fromRich,
  type Line,
  lineText,
  MAX_INDENT,
  MEMBERS,
  modelOutline,
  normalOutline,
  type OutlineLine,
  type Rich,
  richOutline,
  type Style,
  sheetLine,
  toRich,
} from "../todo-sheet/context-model";

const SEEDS = (process.env.CONTEXT_FUZZ_SEEDS ?? "11,23,37")
  .split(",")
  .map(Number);
const SESSIONS = Number(process.env.CONTEXT_FUZZ_SESSIONS ?? 8);
const STEPS = Number(process.env.CONTEXT_FUZZ_STEPS ?? 16);
const ITEM = "Rec003";
const TITLE = "Quantity add ons in stripe checkout?";
const SAVED_EVENT = "todo-sheet:saved";
const LETTERS = "abcdefghijklmnopqrstuvwxyz";
const WHITESPACE = /\s+/g;

type Place = "pane" | "sheet";
type Saved = Rich | null | "fixture";

interface Run {
  readonly errors: string[];
  lines: Line[];
  readonly log: string[];
  readonly page: Page;
  readonly rng: Rng;
  saved: Saved;
  saves: number;
}

const MARKUP: Readonly<Record<Style, string>> = {
  bold: "*",
  italic: "_",
  strike: "~",
  code: "`",
};

const SHORTCUT: Readonly<Partial<Record<Style, string>>> = {
  bold: "ControlOrMeta+B",
  italic: "ControlOrMeta+I",
  strike: "ControlOrMeta+Shift+X",
};

const editorOutline = (root: Element): OutlineLine[] => {
  const out: OutlineLine[] = [];
  const blocks = new Set(["UL", "OL", "DIV", "P", "BLOCKQUOTE", "PRE"]);
  const clean = (text: string | null) =>
    (text ?? "").replaceAll("\u200b", "").replaceAll("\u00a0", " ");
  let run: string | null = null;
  const end = () => {
    if (run !== null) {
      out.push({ kind: "para", indent: 0, text: clean(run) });
      run = null;
    }
  };
  const list = (element: Element, indent: number) => {
    for (const child of element.children) {
      if (child.tagName === "UL" || child.tagName === "OL") {
        list(child, indent + 1);
      } else {
        out.push({
          kind: element.tagName === "OL" ? "ordered" : "bullet",
          indent,
          text: clean(child.textContent),
        });
      }
    }
  };
  const walk = (parent: Node) => {
    for (const node of parent.childNodes) {
      const tag = node instanceof Element ? node.tagName : "";
      if (node instanceof Element && (tag === "UL" || tag === "OL")) {
        end();
        list(node, 0);
      } else if (node instanceof Element && (tag === "DIV" || tag === "P")) {
        end();
        if ([...node.children].some((child) => blocks.has(child.tagName))) {
          walk(node);
          end();
        } else {
          out.push({ kind: "para", indent: 0, text: clean(node.textContent) });
        }
      } else if (tag === "BR") {
        run ??= "";
        end();
      } else {
        run = (run ?? "") + (node.textContent ?? "");
      }
    }
  };
  walk(root);
  end();
  return out;
};

interface ViewLine extends OutlineLine {
  readonly marker: string;
}

const viewOutline = (root: Element): ViewLine[] =>
  [...root.querySelectorAll("p, ul, ol")].flatMap((element): ViewLine[] => {
    if (element.tagName === "P") {
      const copy = element.cloneNode(true) as Element;
      for (const gap of copy.querySelectorAll("[data-paragraph-break]")) {
        gap.replaceWith("\n\n");
      }
      return (copy.textContent ?? "")
        .split("\n")
        .map((text) => ({ kind: "para", indent: 0, text, marker: "" }));
    }
    const padding = (element as HTMLElement).style.paddingLeft;
    const indent = Number.parseFloat(padding.split("* ")[1] ?? "0") / 5;
    return [...element.children].map((item) => ({
      kind: element.tagName === "OL" ? "ordered" : "bullet",
      indent,
      marker: item.children[0]?.textContent ?? "",
      text: item.children[1]?.textContent ?? "",
    }));
  });

const BULLETS = ["•", "◦", "▪"];
const ROMAN: readonly [number, string][] = [
  [10, "x"],
  [9, "ix"],
  [5, "v"],
  [4, "iv"],
  [1, "i"],
];
const roman = (value: number): string => {
  const step = ROMAN.find(([size]) => size <= value);
  return step === undefined ? "" : step[1] + roman(value - step[0]);
};

const markers = (rich: Rich) =>
  rich.blocks.flatMap((block) => {
    if (block._tag === "Section") {
      return block.inlines
        .map((inline) => (inline._tag === "Text" ? inline.text : ""))
        .join("")
        .split("\n")
        .map(() => "");
    }
    return block.items.map((_, index) => {
      if (block.style === "bullet") {
        return BULLETS[block.indent % 3] ?? "";
      }
      const number = index + 1 + (block.offset ?? 0);
      const level = block.indent % 3;
      if (level === 1) {
        return `${String.fromCharCode(96 + ((number - 1) % 26) + 1)}.`;
      }
      return level === 2 ? `${roman(number)}.` : `${number}.`;
    });
  });

const word = (rng: Rng) =>
  Array.from({ length: rng.int(3, 7) }, () =>
    LETTERS.charAt(rng.int(0, LETTERS.length - 1))
  ).join("");

const current = (run: Run): Line => {
  const line = run.lines.at(-1);
  if (line === undefined) {
    throw new Error("no line");
  }
  return line;
};

const editor = (run: Run) =>
  run.page.getByRole("textbox", { name: "Context", exact: true });

const space = async (run: Run) => {
  const line = current(run);
  if (lineText(line) !== "" && !lineText(line).endsWith(" ")) {
    await run.page.keyboard.type(" ");
    line.pieces.push({ _tag: "Text", text: " " });
  }
};

const typeWord = async (run: Run) => {
  await space(run);
  const text = word(run.rng);
  const how = run.rng.weighted<"plain" | "shortcut" | "markup">([
    ["plain", 4],
    ["shortcut", 2],
    ["markup", 2],
  ]);
  const { keyboard } = run.page;
  if (how === "plain") {
    await keyboard.type(text);
    current(run).pieces.push({ _tag: "Text", text });
    return `type ${text}`;
  }
  const style = run.rng.pick<Style>(
    how === "shortcut"
      ? ["bold", "italic", "strike"]
      : ["bold", "italic", "strike", "code"]
  );
  if (how === "shortcut") {
    const key = SHORTCUT[style] ?? "";
    await keyboard.press(key);
    await keyboard.type(text);
    await keyboard.press(key);
    await keyboard.type(" ");
    current(run).pieces.push(
      { _tag: "Text", text, style },
      { _tag: "Text", text: " " }
    );
    return `${how} ${style} ${text}`;
  }
  await keyboard.type(`${MARKUP[style]}${text}${MARKUP[style]}`);
  current(run).pieces.push({ _tag: "Text", text, style });
  return `${how} ${style} ${text}`;
};

const shiftOut = (line: Line) => {
  line.fresh = false;
  if (line.kind !== "para" && line.indent > 0) {
    line.indent -= 1;
  } else {
    line.kind = "para";
    line.indent = 0;
  }
};

const newline = async (run: Run) => {
  await run.page.keyboard.press("Shift+Enter");
  const line = current(run);
  if (line.kind !== "para" && lineText(line).trim() === "") {
    shiftOut(line);
    return "shift+enter on empty item";
  }
  run.lines.push({
    kind: line.kind,
    indent: line.kind === "para" ? 0 : line.indent,
    pieces: [],
  });
  return "shift+enter";
};

const startList = async (run: Run) => {
  const line = current(run);
  if (line.kind !== "para" || lineText(line) !== "") {
    return null;
  }
  const marker = run.rng.pick(["- ", "* ", "1. "]);
  await run.page.keyboard.type(marker);
  line.kind = marker === "1. " ? "ordered" : "bullet";
  line.fresh = true;
  return `start list "${marker}"`;
};

const afterStyled = (run: Run) => {
  const last = current(run).pieces.at(-1);
  return last?._tag === "Text" && last.style !== undefined;
};

const tab = async (run: Run) => {
  const line = current(run);
  if (line.kind === "para" || afterStyled(run)) {
    return null;
  }
  const back = run.rng.chance(0.4);
  await run.page.keyboard.press(back ? "Shift+Tab" : "Tab");
  if (back) {
    shiftOut(line);
  } else if (line.indent < MAX_INDENT) {
    line.indent += 1;
    line.fresh = false;
  }
  return back ? "shift+tab" : `tab to ${line.indent}`;
};

const backspace = async (run: Run) => {
  const line = current(run);
  if (lineText(line) !== "" || run.lines.length < 2) {
    return null;
  }
  await run.page.keyboard.press("Backspace");
  if (line.kind === "para") {
    run.lines.pop();
    return "backspace joins the empty line up";
  }
  shiftOut(line);
  return "backspace on empty item";
};

const paste = (run: Run, text: string) =>
  editor(run).evaluate((element, data) => {
    const transfer = new DataTransfer();
    transfer.setData("text/plain", data);
    element.dispatchEvent(
      new ClipboardEvent("paste", {
        bubbles: true,
        cancelable: true,
        clipboardData: transfer,
      })
    );
  }, text);

const link = async (run: Run) => {
  await space(run);
  const url = `https://example.com/${word(run.rng)}`;
  await paste(run, url);
  current(run).pieces.push({ _tag: "Link", url });
  return `paste link ${url}`;
};

const mention = async (run: Run) => {
  await space(run);
  const [memberId, name] = run.rng.pick(Object.entries(MEMBERS));
  await run.page.keyboard.type(`@${name.slice(0, 3)}`);
  await expect(
    run.page.getByRole("option", { name: new RegExp(name) }).first()
  ).toBeVisible();
  await run.page.keyboard.press("Enter");
  current(run).pieces.push(
    { _tag: "MemberMention", memberId },
    { _tag: "Text", text: " " }
  );
  return `mention ${name}`;
};

const pasteSlack = async (run: Run) => {
  const line = current(run);
  if (line.kind !== "para" || lineText(line) !== "") {
    return null;
  }
  const [lead, bold, first, second] = Array.from({ length: 4 }, () =>
    word(run.rng)
  );
  const depth = run.rng.int(1, 3);
  await paste(
    run,
    `${lead} *${bold}*\n- ${first}\n${"  ".repeat(depth)}- ${second}`
  );
  run.lines.pop();
  run.lines.push(
    {
      kind: "para",
      indent: 0,
      pieces: [
        { _tag: "Text", text: `${lead} ` },
        { _tag: "Text", text: bold ?? "", style: "bold" },
      ],
    },
    {
      kind: "bullet",
      indent: 0,
      fresh: true,
      pieces: [{ _tag: "Text", text: first ?? "" }],
    },
    {
      kind: "bullet",
      indent: 1,
      pieces: [{ _tag: "Text", text: second ?? "" }],
    }
  );
  return `paste slack markup, nested ${depth}`;
};

const undoRedo = async (run: Run) => {
  if (current(run).pieces.at(-1)?._tag !== "Text" || afterStyled(run)) {
    return null;
  }
  const before = await editor(run).evaluate(editorOutline);
  await run.page.keyboard.press("ControlOrMeta+Z");
  await run.page.keyboard.press("ControlOrMeta+Shift+Z");
  await expect.poll(() => editor(run).evaluate(editorOutline)).toEqual(before);
  return "undo then redo";
};

type Step = (run: Run) => Promise<string | null>;

const STEP_WEIGHTS: readonly (readonly [Step, number])[] = [
  [typeWord, 8],
  [newline, 4],
  [startList, 3],
  [tab, 5],
  [backspace, 1],
  [link, 1],
  [mention, 1],
  [pasteSlack, 1],
  [undoRedo, 1],
];

const checkEditor = async (run: Run) => {
  await expect
    .poll(
      async () => normalOutline(await editor(run).evaluate(editorOutline)),
      {
        message: run.log.join("\n"),
        timeout: 3000,
      }
    )
    .toEqual(modelOutline(run.lines));
};

const pane = (page: Page) =>
  page.getByRole("complementary", { name: "Item details" });

const paneField = (page: Page) =>
  pane(page)
    .locator('[data-design="todo-pane-field"]')
    .filter({ hasText: "Context" })
    .locator("dd");

const sheetCell = (page: Page): Locator =>
  page
    .locator('[data-design="todo-row"]')
    .filter({ hasText: TITLE })
    .locator(`button[data-cell="${ITEM}:Context"]`);

const show = async (page: Page, place: Place) => {
  const opened = (await pane(page).count()) > 0;
  if (place === "sheet" && opened) {
    await pane(page)
      .getByRole("button", { name: "Close", exact: true })
      .click();
    await expect(sheetCell(page)).toBeVisible();
  } else if (place === "pane" && !opened) {
    await page
      .locator('[data-design="todo-row"]')
      .getByRole("button", { name: TITLE, exact: true })
      .click();
    await expect(paneField(page).locator("button")).toBeVisible();
  }
};

const open = async (run: Run, place: Place) => {
  await show(run.page, place);
  await (place === "pane"
    ? paneField(run.page).locator("button")
    : sheetCell(run.page)
  ).focus();
  await run.page.keyboard.press("Enter");
  await expect(editor(run)).toBeFocused();
  if (run.saved === "fixture") {
    return;
  }
  const expected =
    run.saved === null ? [] : normalOutline(richOutline(run.saved));
  await expect
    .poll(
      async () => normalOutline(await editor(run).evaluate(editorOutline)),
      {
        message: `re-opened editor shows the saved value\n${run.log.join("\n")}`,
      }
    )
    .toEqual(expected);
};

const savedValues = (page: Page) =>
  page.evaluate(
    () => (window as unknown as { contextSaves: unknown[] }).contextSaves
  );

const isBlank = (lines: readonly Line[]) =>
  lines.every((line) => lineText(line).trim() === "");

const close = async (run: Run, place: Place) => {
  const exits: (readonly ["enter" | "blur" | "escape" | "tab", number])[] = [
    ["enter", 4],
    ["blur", 2],
  ];
  if (run.saved !== "fixture") {
    exits.push(["escape", 1]);
  }
  if (current(run).kind === "para") {
    exits.push(["tab", 1]);
  }
  const exit = run.rng.weighted(exits);
  run.log.push(`exit ${exit} (${place})`);
  if (exit === "blur") {
    await editor(run).evaluate((element: HTMLElement) => element.blur());
  } else {
    await run.page.keyboard.press(
      { enter: "Enter", escape: "Escape", tab: "Tab" }[exit]
    );
  }
  await expect(editor(run)).toHaveCount(0);
  if (exit === "tab") {
    await run.page.evaluate(() =>
      (document.activeElement as HTMLElement | null)?.blur()
    );
  }
  const next = isBlank(run.lines) ? null : toRich(run.lines);
  const changed = JSON.stringify(next) !== JSON.stringify(run.saved);
  if (exit !== "escape" && changed) {
    run.saves += 1;
    run.saved = next;
  }
  await expect
    .poll(async () => (await savedValues(run.page)).length, {
      message: run.log.join("\n"),
    })
    .toBe(run.saves);
  const saved = run.saved === "fixture" ? null : run.saved;
  if (run.saves > 0) {
    const last = (await savedValues(run.page)).at(-1);
    expect(last, run.log.join("\n")).toEqual({
      fieldId: "Context",
      value: saved === null ? { _tag: "Empty" } : { _tag: "Text", rich: saved },
    });
  }
  run.lines = fromRich(saved);
  await checkView(run, saved, place);
};

const checkView = async (run: Run, saved: Rich | null, place: Place) => {
  const field = place === "pane" ? paneField(run.page) : sheetCell(run.page);
  if (saved === null) {
    await expect(field).toContainText("Add");
    return;
  }
  if (place === "sheet") {
    await expect
      .poll(
        async () =>
          ((await field.textContent()) ?? "").replace(WHITESPACE, " ").trim(),
        { message: `sheet view\n${run.log.join("\n")}` }
      )
      .toBe(sheetLine(saved).replace(WHITESPACE, " ").trim());
    return;
  }
  const expected = normalOutline(richOutline(saved, true));
  const marks = markers(saved);
  await expect
    .poll(
      async () => {
        const shown = await paneField(run.page).evaluate(viewOutline);
        return normalOutline(shown).map((line, index) => ({
          ...line,
          marker: shown[index]?.marker ?? "",
        }));
      },
      { message: `pane view\n${run.log.join("\n")}` }
    )
    .toEqual(
      expected.map((line, index) => ({ ...line, marker: marks[index] ?? "" }))
    );
};

const session = async (run: Run, index: number) => {
  const place: Place = run.rng.chance(0.35) ? "sheet" : "pane";
  run.log.push(`— session ${index} in the ${place}`);
  await open(run, place);
  if (index === 0) {
    await run.page.keyboard.press("ControlOrMeta+A");
    await run.page.keyboard.press("Backspace");
    run.lines = [{ kind: "para", indent: 0, pieces: [] }];
  }
  for (let step = 0; step < STEPS; step += 1) {
    const action = run.rng.weighted(STEP_WEIGHTS);
    const done = await action(run);
    if (done !== null) {
      run.log.push(done);
      await checkEditor(run);
    }
  }
  expect(run.errors, run.log.join("\n")).toEqual([]);
  await close(run, place);
};

const begin = async (page: Page, seed: number): Promise<Run> => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  await page.addInitScript((event) => {
    const saves: unknown[] = [];
    Object.assign(window, { contextSaves: saves });
    window.addEventListener(event, (saved) =>
      saves.push((saved as CustomEvent).detail)
    );
  }, SAVED_EVENT);
  await page.goto(
    `/dev/todo-sheet?board=05-views-item-open&item=F0TODOSHEET:${ITEM}`
  );
  await expect(paneField(page).locator("button")).toBeVisible({
    timeout: 60_000,
  });
  return {
    errors,
    lines: [],
    log: [`seed ${seed}`],
    page,
    rng: makeRng(seed),
    saved: "fixture",
    saves: 0,
  };
};

test.use({ viewport: { width: 1440, height: 900 } });

test("Context bullets nest to Slack's eight levels and back out", async ({
  page,
}) => {
  const run = await begin(page, 1);
  const { keyboard } = page;
  await open(run, "pane");
  await keyboard.press("ControlOrMeta+A");
  await keyboard.press("Backspace");
  await keyboard.type("- ");
  run.lines = [];
  for (let indent = 0; indent <= MAX_INDENT + 1; indent += 1) {
    const text = `level${indent}`;
    await keyboard.type(text);
    run.lines.push({
      kind: "bullet",
      indent: Math.min(indent, MAX_INDENT),
      pieces: [{ _tag: "Text", text }],
    });
    await keyboard.press("Shift+Enter");
    await keyboard.press("Tab");
  }
  run.lines.push({ kind: "bullet", indent: MAX_INDENT, pieces: [] });
  await keyboard.press("Shift+Enter");
  const back = run.lines.at(-1);
  if (back !== undefined) {
    back.indent = MAX_INDENT - 1;
    back.pieces = [{ _tag: "Text", text: "back" }];
  }
  await keyboard.type("back");
  await keyboard.press("Shift+Enter");
  await keyboard.press("Backspace");
  run.lines.push({
    kind: "bullet",
    indent: MAX_INDENT - 2,
    pieces: [{ _tag: "Text", text: "up" }],
  });
  await keyboard.type("up");
  run.log.push("nested to the deepest level and back out");
  await checkEditor(run);
  await close(run, "pane");
  await open(run, "pane");
  await keyboard.press("Escape");
  expect(run.errors).toEqual([]);
});

for (const seed of SEEDS) {
  test(`Context editing survives fuzz seed ${seed}`, async ({ page }) => {
    test.setTimeout(240_000);
    const run = await begin(page, seed);
    for (let index = 0; index < SESSIONS; index += 1) {
      await session(run, index);
    }
    expect(run.errors).toEqual([]);
  });
}
