import type { AnyFieldApi } from "@tanstack/react-form";

export const AUTOSAVE_DEBOUNCE_MS = 600;

export const QUIETLY = { dontRunListeners: true } as const;

interface TextChange {
  readonly fieldApi: AnyFieldApi;
  readonly value: string;
}

export const autosaveText = (
  current: string,
  save: (value: string) => void
) => {
  const saveChanged = (value: string) => {
    const trimmed = value.trim();
    if (trimmed !== "" && trimmed !== current) {
      save(trimmed);
    }
  };
  return {
    onBlur: ({ fieldApi, value }: TextChange) => {
      const pending = fieldApi.timeoutIds.listeners.change;
      if (pending === null) {
        return;
      }
      clearTimeout(pending);
      fieldApi.timeoutIds.listeners.change = null;
      saveChanged(value);
    },
    onChange: ({ value }: TextChange) => saveChanged(value),
    onChangeDebounceMs: AUTOSAVE_DEBOUNCE_MS,
  };
};
