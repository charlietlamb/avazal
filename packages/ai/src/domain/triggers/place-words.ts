import { normalise } from "./pick-named";

export const EXTERNAL_SENDER = "external";

const CUSTOMER_WORDS = [
  "customer",
  "customers",
  "client",
  "clients",
  "external",
];

export const isCustomerWord = (word: string) =>
  CUSTOMER_WORDS.includes(normalise(word));

interface PlaceWord {
  readonly id: string;
  readonly label: string;
  readonly words: readonly string[];
}

const PLACE_WORDS: readonly PlaceWord[] = [
  {
    id: "@dms",
    label: "DMs",
    words: ["dm", "dms", "direct message", "direct messages"],
  },
  { id: "@email", label: "email", words: ["email", "emails", "mail"] },
  {
    id: "@slack-connect",
    label: "Slack Connect",
    words: [
      "slack connect",
      "shared channel",
      "shared channels",
      "slack-connect",
    ],
  },
];

export const placeIdOf = (word: string): string | undefined =>
  PLACE_WORDS.find(({ words }) => words.includes(normalise(word)))?.id;

export const placeLabelOf = (id: string): string | undefined =>
  PLACE_WORDS.find((place) => place.id === id)?.label;
