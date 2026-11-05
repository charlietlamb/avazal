const ANGLE_ADDRESS = /<([^>]+)>\s*$/;

export const addressOf = (header: string) =>
  (header.match(ANGLE_ADDRESS)?.[1] ?? header).trim().toLowerCase();
