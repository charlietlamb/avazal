const OWNS_ITS_KEYS = '[role="alertdialog"], [role="menu"], [role="listbox"]';

export const ownsItsKeys = (target: EventTarget | null) =>
  target instanceof Element && target.closest(OWNS_ITS_KEYS) !== null;
