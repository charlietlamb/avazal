export const progressScale = (value: number) =>
  `scaleX(${Math.min(Math.max(value, 0), 1)})`;
