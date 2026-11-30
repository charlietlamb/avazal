export const LINEAR_GROWTH = 40;

const SCALE = 10;
const WARMUPS = 3;
const SAMPLES = 9;

const elapsed = (run: () => unknown, times: number) => {
  const started = performance.now();
  for (let time = 0; time < times; time += 1) {
    run();
  }
  return performance.now() - started;
};

export const growth = (workload: (scale: number) => () => unknown) => {
  const small = workload(1);
  const large = workload(SCALE);
  let fastestSmall = Number.POSITIVE_INFINITY;
  let fastestLarge = Number.POSITIVE_INFINITY;
  for (let sample = -WARMUPS; sample < SAMPLES; sample += 1) {
    const smallTime = elapsed(small, SCALE) / SCALE;
    const largeTime = elapsed(large, 1);
    if (sample >= 0) {
      fastestSmall = Math.min(fastestSmall, smallTime);
      fastestLarge = Math.min(fastestLarge, largeTime);
    }
  }
  return fastestLarge / fastestSmall;
};
