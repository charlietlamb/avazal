export function nextInboxAsk(order: readonly string[], ask: string) {
  const index = order.indexOf(ask);
  return order[index + 1] ?? order[index - 1];
}
