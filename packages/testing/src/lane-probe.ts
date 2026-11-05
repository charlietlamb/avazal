export const requiredEnv = (name: string) => {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is required`);
  }
  return value;
};

export const until = async <A>(
  probe: () => Promise<A | undefined>,
  limitMs: number,
  everyMs = 100
) => {
  const start = performance.now();
  for (;;) {
    const value = await probe();
    if (value !== undefined) {
      return value;
    }
    if (performance.now() - start > limitMs) {
      throw new Error("timed out");
    }
    await Bun.sleep(everyMs);
  }
};

/* Collects failed budget checks so a lane prints every line before it exits. */
export const makeVerdicts = () => {
  const failures: string[] = [];
  return {
    verdict: (passed: boolean, label: string) => {
      if (!passed) {
        failures.push(label);
      }
      return passed ? "PASS" : "FAIL";
    },
    exitCode: () => (failures.length === 0 ? 0 : 1),
  };
};
