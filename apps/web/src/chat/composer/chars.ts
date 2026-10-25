export const NBSP = String.fromCharCode(0xa0);
export const ZERO_WIDTH_SPACE = String.fromCharCode(0x20_0b);

export const plainSpaces = (text: string) =>
  text.replaceAll(NBSP, " ").replaceAll(ZERO_WIDTH_SPACE, "");
