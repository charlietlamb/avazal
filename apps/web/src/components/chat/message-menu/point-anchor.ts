export interface PointAnchor {
  readonly getBoundingClientRect: () => DOMRect;
}

export const pointAnchor = (x: number, y: number): PointAnchor => {
  const rect = new DOMRect(x, y, 0, 0);
  return { getBoundingClientRect: () => rect };
};
