import { scriptedJudge } from "../../support/test-judge";

const CUSTOMERS = ["globex", "acme", "northwind", "halcyon"];

interface Card {
  readonly content?: string;
  readonly conversation?: string;
  readonly namedBySource?: boolean;
  readonly title?: string;
}

const customerOf = (card: Card) => {
  const words =
    `${card.title} ${card.content} ${card.conversation}`.toLowerCase();
  return CUSTOMERS.find((customer) => words.includes(customer));
};

const belongs = (source: Card, card: Card) => {
  const customer = customerOf(source);
  return (
    card.namedBySource === true ||
    (customer !== undefined && customerOf(card) === customer)
  );
};

export const scenarioJudge = scriptedJudge((state) => {
  const { source, candidates } = state as {
    readonly source: Card;
    readonly candidates: Readonly<Record<string, Card>>;
  };
  return Object.fromEntries(
    Object.entries(candidates).map(([name, card]) => [
      name,
      belongs(source, card) ? 0.93 : 0.04,
    ])
  );
});
