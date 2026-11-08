export type PlayerKey =
  | "toggle"
  | "back"
  | "forward"
  | "louder"
  | "quieter"
  | "mute"
  | "expand";

export type KeyTarget = "player" | "button" | "slider";

const KEYS: Readonly<Record<string, PlayerKey>> = {
  " ": "toggle",
  k: "toggle",
  ArrowLeft: "back",
  ArrowRight: "forward",
  ArrowUp: "louder",
  ArrowDown: "quieter",
  m: "mute",
  f: "expand",
};

const OWNED_BY: Readonly<Record<KeyTarget, ReadonlySet<string>>> = {
  player: new Set(),
  button: new Set([" ", "Enter"]),
  slider: new Set(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"]),
};

export const playerKey = (
  event: Pick<KeyboardEvent, "key" | "altKey" | "ctrlKey" | "metaKey">,
  target: KeyTarget
): PlayerKey | null => {
  if (event.altKey || event.ctrlKey || event.metaKey) {
    return null;
  }
  if (OWNED_BY[target].has(event.key)) {
    return null;
  }
  return (
    KEYS[event.key.length === 1 ? event.key.toLowerCase() : event.key] ?? null
  );
};

export const keyTarget = (element: EventTarget | null): KeyTarget => {
  if (!(element instanceof Element)) {
    return "player";
  }
  if (element.closest('[role="slider"]') !== null) {
    return "slider";
  }
  return element.closest("button, a, [role='menuitem']") === null
    ? "player"
    : "button";
};
