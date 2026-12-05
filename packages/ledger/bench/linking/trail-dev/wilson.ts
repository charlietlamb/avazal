const Z = 1.959_963_984_540_054;

export const wilson = (hit: number, n: number) => {
  if (n === 0) {
    return { lo: 0, hi: 1 };
  }
  const p = hit / n;
  const z2 = Z * Z;
  const centre = (p + z2 / (2 * n)) / (1 + z2 / n);
  const half =
    (Z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / (1 + z2 / n);
  return { lo: Math.max(0, centre - half), hi: Math.min(1, centre + half) };
};
