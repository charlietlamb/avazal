import type { KeyboardEvent } from "react";

export const runMenuShortcut = (event: KeyboardEvent<HTMLElement>) => {
  if (event.metaKey || event.ctrlKey || event.altKey) {
    return;
  }
  const item = event.currentTarget.querySelector<HTMLElement>(
    `[data-shortcut="${CSS.escape(event.key.toLowerCase())}"]`
  );
  if (item !== null) {
    event.preventDefault();
    event.stopPropagation();
    item.click();
  }
};
