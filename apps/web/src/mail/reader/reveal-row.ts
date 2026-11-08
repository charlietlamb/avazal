export interface RowTarget {
  readonly focus: (options: FocusOptions) => void;
  readonly scrollIntoView: (options: ScrollIntoViewOptions) => void;
}

type MountRow = (id: string) => void;

const mounters = new Set<MountRow>();

export const registerRowMounter = (mount: MountRow) => {
  mounters.add(mount);
  return () => {
    mounters.delete(mount);
  };
};

const findRow = (id: string): RowTarget | null =>
  document.querySelector<HTMLElement>(
    `[data-thread="${CSS.escape(id)}"] > [data-row-link]`
  );

export const revealRow = (
  id: string | null,
  find: (id: string) => RowTarget | null = findRow
) => {
  if (id === null) {
    return;
  }
  if (find(id) === null) {
    for (const mount of mounters) {
      mount(id);
    }
  }
  const row = find(id);
  row?.focus({ preventScroll: true });
  row?.scrollIntoView({ block: "nearest" });
};
