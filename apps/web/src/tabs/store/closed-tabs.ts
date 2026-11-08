const MAX_CLOSED = 20;
const closed: string[] = [];

export const rememberClosed = (href: string) => {
  closed.push(href);
  if (closed.length > MAX_CLOSED) {
    closed.shift();
  }
};

export const takeClosed = () => closed.pop() ?? null;

export const hasClosed = () => closed.length > 0;
