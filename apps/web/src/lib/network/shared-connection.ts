const open = new Map<string, { close: () => void; users: number }>();

/* One live connection per key however many surfaces want it: split panes each
   mount their own pages, and browsers allow only six HTTP/1.1 streams per origin. */
export const shareConnection = (key: string, connect: () => () => void) => {
  const known = open.get(key);
  const entry = known ?? { close: connect(), users: 0 };
  entry.users += 1;
  open.set(key, entry);
  let released = false;
  return () => {
    if (released) {
      return;
    }
    released = true;
    entry.users -= 1;
    if (entry.users === 0) {
      open.delete(key);
      entry.close();
    }
  };
};
