const BEAT = 520;

export const TIMELINE = [
  { scene: "design", duration: 5 * BEAT },
  { scene: "drag", duration: 2 * BEAT },
  { scene: "dropped", duration: 2 * BEAT },
  { scene: "split", duration: 2 * BEAT },
  { scene: "jump", duration: 3 * BEAT },
  { scene: "thread", duration: 6 * BEAT },
  { scene: "replied", duration: 3 * BEAT },
  { scene: "new-tab", duration: 4 * BEAT },
  { scene: "search", duration: 4 * BEAT },
  { scene: "canvas", duration: 7 * BEAT },
  { scene: "todos", duration: 4 * BEAT },
  { scene: "inbox", duration: 2 * BEAT },
  { scene: "complete", duration: 5 * BEAT },
] as const;

export type WorkspaceScene = (typeof TIMELINE)[number]["scene"];

export type DemoPane =
  | "design"
  | "eng"
  | "thread"
  | "new-tab"
  | "canvas"
  | "todos"
  | "inbox";

interface Layout {
  readonly primary: DemoPane;
  readonly secondary?: DemoPane;
  readonly showPrimaryOnMobile?: boolean;
  readonly sidebar?: boolean;
}

export const LAYOUTS: Record<WorkspaceScene, Layout> = {
  design: { primary: "design", sidebar: true },
  drag: { primary: "design", sidebar: true },
  dropped: { primary: "design", secondary: "eng", sidebar: true },
  split: { primary: "design", secondary: "eng" },
  jump: { primary: "design", secondary: "eng" },
  thread: { primary: "design", secondary: "thread" },
  replied: { primary: "design", secondary: "thread" },
  "new-tab": { primary: "new-tab" },
  search: { primary: "new-tab" },
  canvas: { primary: "design", secondary: "canvas" },
  todos: { primary: "todos" },
  inbox: { primary: "inbox" },
  complete: { primary: "design", secondary: "eng", showPrimaryOnMobile: true },
};
