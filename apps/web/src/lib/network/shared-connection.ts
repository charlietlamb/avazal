export const VIEW_SWITCH_LINGER_MS = 120_000;

interface Shared {
  close: () => void;
  linger?: ReturnType<typeof setTimeout>;
  users: number;
}

const open = new Map<string, Shared>();

/* One live connection per key however many surfaces want it: split panes each
   mount their own pages, and browsers allow only six HTTP/1.1 streams per origin. */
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
