export const VIEW_SWITCH_LINGER_MS = 120_000;

interface Shared {
  close: () => void;
  linger?: ReturnType<typeof setTimeout>;
  users: number;
}

const open = new Map<string, Shared>();

export const shareConnection = (
  key: string,
  connect: () => () => void,
  lingerMs = 0
) => {
  const entry = open.get(key) ?? { close: connect(), users: 0 };
  clearTimeout(entry.linger);
  entry.users += 1;
  open.set(key, entry);
  let released = false;
  const end = () => {
    open.delete(key);
    entry.close();
  };
  return () => {
    if (released) {
      return;
    }
    released = true;
    entry.users -= 1;
    if (entry.users > 0) {
      return;
    }
    if (lingerMs === 0) {
      end();
    } else {
      entry.linger = setTimeout(end, lingerMs);
    }
  };
};
