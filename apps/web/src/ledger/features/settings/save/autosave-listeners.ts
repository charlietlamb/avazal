export const AUTOSAVE_DEBOUNCE_MS = 600;

export const QUIETLY = { dontRunListeners: true } as const;

export const autosaveText = (
  current: string,
  save: (value: string) => void
) => ({
  onChange: ({ value }: { readonly value: string }) => {
    const trimmed = value.trim();
    if (trimmed !== "" && trimmed !== current) {
      save(trimmed);
    }
  },
  onChangeDebounceMs: AUTOSAVE_DEBOUNCE_MS,
});
