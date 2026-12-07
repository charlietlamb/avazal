import { isPersonActor } from "../../identity/person-actor";
import type { Account } from "./github-payloads";

type Author = "owner" | "human" | "agent";
type Fields = Readonly<Record<string, unknown>>;

const DATA = "data.";
const AVATAR_ORIGIN = "https://avatars.githubusercontent.com/";

const imageOf = ({ avatar_url: url }: Account) =>
  url?.startsWith(AVATAR_ORIGIN) ? { actorImage: url } : {};

export const isBot = ({ login, type }: Account) =>
  type === "Bot" || !isPersonActor(`github:user:${login}`);

export const clip = (max: number) => (value: string | null | undefined) =>
  value === undefined || value === null || value === ""
    ? undefined
    : value.slice(0, max);

const entriesOf = (fields: Fields, author: Author) =>
  Object.entries(fields)
    .filter(([, value]) => value !== undefined && value !== null)
    .map(([path, value]) => [path, value, author] as const);

export const authored = (
  actor: Account,
  fields: { readonly owner: Fields; readonly human: Fields },
  fallbackTitle: string
) => {
  const bot = isBot(actor);
  const entries = [
    ...entriesOf(fields.owner, bot ? "agent" : "owner"),
    ...entriesOf(fields.human, bot ? "agent" : "human"),
  ];
  const pick = (own: (path: string) => boolean, strip: number) =>
    Object.fromEntries(
      entries
        .filter(([path]) => own(path))
        .map(([path, value]) => [path.slice(strip), value])
    );
  const top = pick((path) => !path.startsWith(DATA), 0) as {
    title?: string;
    text?: string;
  };
  return {
    ...top,
    title: top.title ?? fallbackTitle,
    data: {
      ...pick((path) => path.startsWith(DATA), DATA.length),
      ...imageOf(actor),
      provenance: Object.fromEntries(
        entries.map(([path, , author]) => [path, author])
      ),
    },
  };
};
