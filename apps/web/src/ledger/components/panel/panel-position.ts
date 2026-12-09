export interface PanelPosition {
  readonly index: number;
  readonly next: (() => void) | undefined;
  readonly previous: (() => void) | undefined;
  readonly total: number;
}

const stepTo = (id: string | undefined, open: (id: string) => void) =>
  id === undefined ? undefined : () => open(id);

export const positionIn = (
  order: readonly string[],
  current: string,
  open: (id: string) => void
): PanelPosition | null => {
  const index = order.indexOf(current);
  return index < 0
    ? null
    : {
        index,
        total: order.length,
        previous: stepTo(order[index - 1], open),
        next: stepTo(order[index + 1], open),
      };
};
