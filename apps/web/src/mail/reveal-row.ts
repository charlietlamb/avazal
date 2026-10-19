export interface RowTarget {
  readonly focus: (options: FocusOptions) => void;
  readonly scrollIntoView: (options: ScrollIntoViewOptions) => void;
}

const findRow = (id: string): RowTarget | null =>
  document.querySelector<HTMLElement>(`[data-thread="${CSS.escape(id)}"]`);

export const revealRow = (
  id: string | null,
  find: (id: string) => RowTarget | null = findRow
) => {
  const row = id === null ? null : find(id);
  row?.focus({ preventScroll: true });
  row?.scrollIntoView({ block: "nearest" });
};
