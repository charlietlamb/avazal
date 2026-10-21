import { type Artboard, readArtboards } from "./artboards";
import { openPaper } from "./paper-client";
import { loadTree, type PaperNode, texts } from "./paper-tree";

export const DESIGN_PREFIX = "design:";

const NAV_KEYS: Readonly<Record<string, string>> = {
  "New email": "nav-compose",
  Inbox: "nav-inbox",
  Calendar: "nav-calendar",
  Drafts: "nav-drafts",
  Scheduled: "nav-scheduled",
  "Possibly not spam": "nav-rescue",
};

const COMPOSE_LABELS: ReadonlySet<string> = new Set(["From", "To", "Subject"]);
const COUNTER = /^\d+ of \d+$/;
const FOLD = /^\d+ more$/;
const FILE_NAME = /\.(pdf|csv|docx?|xlsx?|pptx?|png|jpe?g|zip)$/i;
const AVATAR_SIZE = 16;
const ROW_AVATAR_SIZE = 18;
const MESSAGE_ROW_HEIGHT = 24;
const SUBJECT_HEIGHT = 28;
const CHIP_HEIGHT = 18;
const BUTTON_HEIGHT = 28;
const FOOTER_HEIGHT = 40;

const named = (node: PaperNode, name: string, key: string): boolean =>
  node.name === name || node.name === `${DESIGN_PREFIX}${key}`;

const frames = (node: PaperNode): PaperNode[] =>
  node.children.filter((child) => child.type === "Frame");

const onlyText = (node: PaperNode): boolean =>
  node.type === "Frame" &&
  node.children.length > 0 &&
  node.children.every((child) => child.type === "Text");

const singleText = (node: PaperNode): PaperNode | null => {
  const [first] = node.children;
  return node.type === "Frame" &&
    node.children.length === 1 &&
    first?.type === "Text"
    ? first
    : null;
};

const isAvatar = (node: PaperNode, size: number): boolean =>
  (node.type === "Frame" || node.type === "Rectangle") &&
  node.width === size &&
  node.height === size;

const hasAvatar = (node: PaperNode, size: number): boolean =>
  node.children.some((child) => isAvatar(child, size));

const directTexts = (node: PaperNode): string[] =>
  node.children
    .filter((child) => child.type === "Text")
    .map((child) => child.text ?? "");

const firstText = (node: PaperNode): string => texts(node)[0] ?? "";

export interface Tag {
  readonly key: string;
  readonly node: PaperNode;
}

const tagPeople = (section: PaperNode, tags: Tag[]): void => {
  tags.push({ node: section, key: "people" });
  for (const row of frames(section)) {
    if (hasAvatar(row, AVATAR_SIZE)) {
      tags.push({ node: row, key: "person" });
    }
  }
};

const tagNav = (section: PaperNode, tags: Tag[]): void => {
  for (const item of frames(section)) {
    const key = NAV_KEYS[firstText(item)];
    if (key !== undefined) {
      tags.push({ node: item, key });
    }
  }
};

const tagSidebar = (sidebar: PaperNode, tags: Tag[]): void => {
  tags.push({ node: sidebar, key: "sidebar" });
  for (const section of sidebar.children) {
    if (named(section, "Top bar", "sidebar-top")) {
      tags.push({ node: section, key: "sidebar-top" });
    } else if (named(section, "People", "people")) {
      tagPeople(section, tags);
    } else if (named(section, "User", "user")) {
      tags.push({ node: section, key: "user" });
    } else if (section.name === "Nav") {
      tagNav(section, tags);
    }
  }
};

const tagTabs = (bar: PaperNode, tags: Tag[]): void => {
  tags.push({ node: bar, key: "tab-bar" });
  for (const child of frames(bar)) {
    if (named(child, "Home tab", "home-tab")) {
      tags.push({ node: child, key: "home-tab" });
    } else if (hasAvatar(child, AVATAR_SIZE) && directTexts(child).length > 0) {
      tags.push({ node: child, key: "thread-tab" });
    } else if (singleText(child) === null) {
      const chip = child.children.find((inner) =>
        named(inner, "Classification chip", "tab-chip")
      );
      if (chip !== undefined) {
        tags.push({ node: chip, key: "tab-chip" });
      }
    } else {
      tags.push({ node: child, key: "view-meta" });
    }
  }
};

const tagRow = (row: PaperNode, tags: Tag[]): void => {
  tags.push({ node: row, key: "row" });
  for (const child of frames(row)) {
    if (named(child, "Row actions", "row-actions")) {
      tags.push({ node: child, key: "row-actions" });
    } else if (
      singleText(child) !== null &&
      child.height === CHIP_HEIGHT &&
      !isAvatar(child, ROW_AVATAR_SIZE)
    ) {
      tags.push({ node: child, key: "row-chip" });
    }
  }
};

const isListRow = (node: PaperNode): boolean =>
  node.name.startsWith("Row") || node.name === `${DESIGN_PREFIX}row`;

const tagList = (column: PaperNode, tags: Tag[]): void => {
  for (const child of column.children) {
    if (named(child, "Filters", "pills")) {
      tags.push({ node: child, key: "pills" });
      for (const pill of frames(child)) {
        tags.push({ node: pill, key: "pill" });
      }
    } else if (isListRow(child)) {
      tagRow(child, tags);
    } else if (onlyText(child)) {
      tags.push({ node: child, key: "day-label" });
    }
  }
};

const isMessageRow = (node: PaperNode): boolean =>
  node.type === "Frame" &&
  node.height === MESSAGE_ROW_HEIGHT &&
  hasAvatar(node, AVATAR_SIZE) &&
  directTexts(node).length >= 2;

const isMessage = (node: PaperNode): boolean => {
  const [header] = node.children;
  return (
    node.type === "Frame" &&
    node.children.length >= 2 &&
    header !== undefined &&
    header.type === "Frame" &&
    header.height === AVATAR_SIZE &&
    hasAvatar(header, AVATAR_SIZE) &&
    directTexts(header).length > 0
  );
};

const sendButton = (node: PaperNode): PaperNode | undefined => {
  let found: PaperNode | undefined;
  const visit = (current: PaperNode): void => {
    if (found !== undefined) {
      return;
    }
    if (
      current.type === "Frame" &&
      current.height === BUTTON_HEIGHT &&
      directTexts(current).includes("Send")
    ) {
      found = current;
      return;
    }
    for (const child of current.children) {
      visit(child);
    }
  };
  visit(node);
  return found;
};

const tagAttachments = (message: PaperNode, tags: Tag[]): void => {
  const visit = (current: PaperNode): void => {
    if (
      current.type === "Frame" &&
      directTexts(current).some((text) => FILE_NAME.test(text))
    ) {
      tags.push({ node: current, key: "attachment" });
      return;
    }
    for (const child of current.children) {
      visit(child);
    }
  };
  visit(message);
};

const tagMessages = (container: PaperNode, tags: Tag[]): void => {
  for (const child of frames(container)) {
    if (isMessageRow(child)) {
      tags.push({ node: child, key: "message-row" });
    } else if (directTexts(child).some((text) => FOLD.test(text))) {
      tags.push({ node: child, key: "fold-row" });
    } else if (isMessage(child)) {
      tags.push({ node: child, key: "message" });
      tagAttachments(child, tags);
    } else {
      tagMessages(child, tags);
    }
  }
};

const rowLabel = (row: PaperNode): string => directTexts(row)[0] ?? "";

const tagCard = (card: PaperNode, tags: Tag[]): boolean => {
  const rows = frames(card);
  const labels = rows.map(rowLabel);
  const send = sendButton(card);
  if (labels.includes("From")) {
    tags.push({ node: card, key: "composer" });
    for (const row of rows) {
      if (COMPOSE_LABELS.has(rowLabel(row))) {
        tags.push({ node: row, key: "compose-field" });
      }
    }
  } else if (labels[0] === "To") {
    tags.push({ node: card, key: "draft-card" });
  } else if (labels.some((label) => label.startsWith("To ")) && send) {
    tags.push({ node: card, key: "composer" });
  } else {
    return false;
  }
  if (send !== undefined) {
    tags.push({ node: send, key: "send" });
  }
  return true;
};

const tagThread = (thread: PaperNode, tags: Tag[]): void => {
  for (const child of frames(thread)) {
    if (named(child, "Back bar", "back-row")) {
      tags.push({ node: child, key: "back-row" });
      const counter = frames(child).find((inner) =>
        COUNTER.test(singleText(inner)?.text ?? "")
      );
      if (counter !== undefined) {
        tags.push({ node: counter, key: "counter" });
      }
    } else if (singleText(child) !== null && child.height === SUBJECT_HEIGHT) {
      tags.push({ node: child, key: "subject" });
    } else if (texts(child).includes("Couldn't load this thread")) {
      tags.push({ node: child, key: "error-card" });
    } else if (!tagCard(child, tags)) {
      if (isMessage(child)) {
        tags.push({ node: child, key: "message" });
        tagAttachments(child, tags);
      } else {
        tagMessages(child, tags);
      }
    }
  }
};

const tagFooter = (footer: PaperNode, tags: Tag[]): void => {
  tags.push({ node: footer, key: "footer" });
  for (const hint of frames(footer)) {
    tags.push({ node: hint, key: "footer-hint" });
  }
};

const tagBody = (body: PaperNode, tags: Tag[]): void => {
  for (const child of frames(body)) {
    if (named(child, "List column", "list")) {
      tagList(child, tags);
    } else if (named(child, "Thread", "thread")) {
      tagThread(child, tags);
    } else {
      tagBody(child, tags);
    }
  }
};

const tagPanel = (panel: PaperNode, tags: Tag[]): void => {
  for (const child of frames(panel)) {
    if (named(child, "Tabs", "tab-bar")) {
      tagTabs(child, tags);
    } else if (child.name === "Body") {
      tagBody(child, tags);
    } else if (texts(child).includes("Marked done")) {
      tags.push({ node: child, key: "toast" });
    } else if (child.height === FOOTER_HEIGHT) {
      tagFooter(child, tags);
    }
  }
};

export const findTags = (board: PaperNode): Tag[] => {
  const tags: Tag[] = [];
  for (const child of board.children) {
    if (named(child, "Sidebar", "sidebar")) {
      tagSidebar(child, tags);
    } else if (named(child, "Panel", "panel")) {
      tagPanel(child, tags);
    } else if (named(child, "Move to menu", "menu")) {
      tags.push({ node: child, key: "menu" });
    }
  }
  return tags;
};

const tagArtboard = async (board: Artboard, apply: boolean): Promise<void> => {
  const paper = await openPaper();
  try {
    const tree = await loadTree(paper, board.id ?? "");
    const tags = findTags(tree);
    const counts = new Map<string, number>();
    for (const tag of tags) {
      counts.set(tag.key, (counts.get(tag.key) ?? 0) + 1);
    }
    const summary = [...counts.entries()]
      .map(([key, count]) => (count > 1 ? `${key}×${count}` : key))
      .join(", ");
    console.log(`${board.slug}: ${summary}`);
    const updates = tags
      .filter((tag) => tag.node.name !== `${DESIGN_PREFIX}${tag.key}`)
      .map((tag) => ({
        nodeId: tag.node.id,
        name: `${DESIGN_PREFIX}${tag.key}`,
      }));
    if (apply && updates.length > 0) {
      await paper.call("rename_nodes", { updates });
    }
  } finally {
    paper.close();
  }
};

if (import.meta.main) {
  const apply = process.argv.includes("--apply");
  const only = process.argv.slice(2).filter((arg) => !arg.startsWith("--"));
  for (const board of readArtboards()) {
    if (board.skipped || board.id === null) {
      continue;
    }
    if (only.length > 0 && !only.includes(board.slug)) {
      continue;
    }
    await tagArtboard(board, apply);
  }
  process.exit(0);
}
