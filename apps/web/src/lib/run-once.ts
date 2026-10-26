const PREFIX = "avazal.once.";

export const runOncePerSession = (key: string, task: () => void) => {
  const stored = `${PREFIX}${key}`;
  if (sessionStorage.getItem(stored) !== null) {
    return;
  }
  sessionStorage.setItem(stored, "1");
  task();
};
