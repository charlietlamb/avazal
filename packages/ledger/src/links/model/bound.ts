const ALPHA = 0.05;
const STEPS = 200;

const LANCZOS = [
  0.999_999_999_999_809_9, 676.520_368_121_885_1, -1259.139_216_722_402_8,
  771.323_428_777_653_1, -176.615_029_162_140_6, 12.507_343_278_686_905,
  -0.138_571_095_265_720_12, 9.984_369_578_019_572e-6,
  1.505_632_735_149_311_6e-7,
];

const logGamma = (x: number): number => {
  if (x < 0.5) {
    return Math.log(Math.PI / Math.sin(Math.PI * x)) - logGamma(1 - x);
  }
  const z = x - 1;
  const t = z + 7.5;
  const series = LANCZOS.slice(1).reduce(
    (sum, coefficient, index) => sum + coefficient / (z + index + 1),
    LANCZOS[0] ?? 1
  );
  return (
    0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(series)
  );
};

const logChoose = (n: number, k: number) =>
  logGamma(n + 1) - logGamma(k + 1) - logGamma(n - k + 1);

const atLeast = (k: number, n: number, p: number) =>
  Array.from({ length: n - k + 1 }, (_, index) => k + index).reduce(
    (sum, i) =>
      sum +
      Math.exp(logChoose(n, i) + i * Math.log(p) + (n - i) * Math.log1p(-p)),
    0
  );

export const clopperPearsonLower = (correct: number, n: number): number => {
  if (correct <= 0) {
    return 0;
  }
  if (correct >= n) {
    return ALPHA ** (1 / n);
  }
  let low = 0;
  let high = 1;
  for (let step = 0; step < STEPS; step += 1) {
    const mid = (low + high) / 2;
    if (atLeast(correct, n, mid) < ALPHA) {
      low = mid;
    } else {
      high = mid;
    }
  }
  return (low + high) / 2;
};
