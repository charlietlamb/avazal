import { Order, Schema } from "effect";
import type { GuardedKind } from "./object-ref";

export const Level = Schema.Literal("view", "reply", "manage");
export type Level = typeof Level.Type;

export const LevelOrder: Order.Order<Level> = Order.mapInput(
  Order.number,
  (level: Level) => Level.literals.indexOf(level)
);
export const atLeast = Order.greaterThanOrEqualTo(LevelOrder);
export const highest = Order.max(LevelOrder);
export const lowest = Order.min(LevelOrder);

const actionLevels = {
  MailThread: { read: "view", reply: "reply", share: "manage" },
  ChatConversation: { read: "view", post: "reply" },
  Contact: { read: "view", edit: "manage", share: "manage" },
  CalendarEvent: { read: "view", share: "manage" },
} as const satisfies {
  readonly [K in GuardedKind]: Readonly<Record<string, Level>>;
};

type LevelTable<T> = {
  readonly [K in keyof T]: { readonly [A in keyof T[K]]: Level };
};

export const actionLevel: LevelTable<typeof actionLevels> = actionLevels;
export type ActionOf<K extends GuardedKind> = keyof (typeof actionLevel)[K];

export const requiredLevel = <K extends GuardedKind>(
  kind: K,
  action: ActionOf<K>
): Level => actionLevel[kind][action];
