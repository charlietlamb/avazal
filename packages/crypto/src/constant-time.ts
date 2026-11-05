import { timingSafeEqual } from "node:crypto";

const encoder = new TextEncoder();

export const constantTimeEqual = (a: string, b: string) => {
  const left = encoder.encode(a);
  const right = encoder.encode(b);
  return left.length === right.length && timingSafeEqual(left, right);
};
