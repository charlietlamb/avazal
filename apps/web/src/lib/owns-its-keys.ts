const OWNS_ITS_KEYS = '[role="alertdialog"], [role="menu"], [role="listbox"]';

export const handledElsewhere = (event: KeyboardEvent) =>
  event.defaultPrevented ||
  (event.target instanceof Element &&
    event.target.closest(OWNS_ITS_KEYS) !== null);
