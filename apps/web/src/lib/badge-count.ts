const MAX_SHOWN = 99;

export const badgeCount = (count: number) =>
  count > MAX_SHOWN ? `${MAX_SHOWN}+` : `${count}`;
