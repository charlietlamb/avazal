import type { Person, PersonRef } from "@/ledger/api/contract/person";
import { at } from "@/ledger/api/mock/clock";
import { seedOwenPair } from "@/ledger/api/mock/seed/owen-pair";

const CAPY_IMAGE = "/sources/capy.png";

export const charlie: PersonRef = { id: "per_charlie", name: "Charlie Lamb" };
export const priya: PersonRef = { id: "per_priya5", name: "Priya Raman" };
export const dan: PersonRef = { id: "per_dan6", name: "Dan Okafor" };
export const maya: PersonRef = { id: "per_maya", name: "Maya Chen" };
export const sam: PersonRef = { id: "per_sam3", name: "Sam Patel" };
export const capy: PersonRef = {
  id: "per_capy",
  name: "Capy",
  image: CAPY_IMAGE,
};
const jo: PersonRef = { id: "per_jo", name: "Jo Park" };
const samReid: PersonRef = { id: "per_samreid3", name: "Sam Reid" };

export type SeedPerson = Person & PersonRef;

export const seedPeople = (): SeedPerson[] => [
  {
    ...charlie,
    team: true,
    member: true,
    email: "charlie@autumn.dev",
    lastSeenAt: at(0, "10:42"),
    accounts: [
      { kind: "slack", handle: "Charlie", key: "slack:user:T01:U01" },
      {
        kind: "github",
        handle: "charlietlamb",
        key: "github:user:charlietlamb",
      },
      { kind: "linear", handle: "charlie", key: "linear:user:charlie" },
    ],
  },
  {
    ...priya,
    team: true,
    member: true,
    email: "priya@autumn.dev",
    lastSeenAt: at(0, "10:37"),
    accounts: [
      { kind: "linear", handle: "Priya Raman", key: "linear:user:priya" },
      { kind: "slack", handle: "@priya", key: "slack:user:T01:U02" },
      { kind: "github", handle: "priyar", key: "github:user:priyar" },
    ],
  },
  {
    ...dan,
    team: true,
    member: true,
    email: "dan@autumn.dev",
    lastSeenAt: at(0, "10:20"),
    accounts: [
      { kind: "github", handle: "danokafor", key: "github:user:danokafor" },
      { kind: "slack", handle: "Dan", key: "slack:user:T01:U03" },
      { kind: "linear", handle: "dan", key: "linear:user:dan" },
    ],
  },
  {
    ...maya,
    team: true,
    member: true,
    email: "maya@autumn.dev",
    lastSeenAt: at(0, "10:48"),
    accounts: [
      { kind: "linear", handle: "maya", key: "linear:user:maya" },
      { kind: "slack", handle: "Maya", key: "slack:user:T01:U04" },
    ],
  },
  {
    ...capy,
    team: true,
    member: false,
    lastSeenAt: at(0, "10:04"),
    accounts: [
      { kind: "github", handle: "capy-agent", key: "github:bot:capy" },
      { kind: "linear", handle: "Capy", key: "linear:app:capy" },
    ],
  },
  {
    ...jo,
    team: false,
    member: false,
    email: "jo@acme.com",
    lastSeenAt: at(1, "16:10"),
    accounts: [
      {
        kind: "webhook",
        handle: "jo@acme.com",
        key: "webhook:email:jo@acme.com",
      },
      { kind: "slack", handle: "Jo Park", key: "slack:user:T02:U11" },
    ],
  },
  {
    ...samReid,
    team: false,
    member: false,
    email: "sam@globex.io",
    lastSeenAt: at(3, "12:40"),
    accounts: [
      {
        kind: "webhook",
        handle: "sam@globex.io",
        key: "webhook:email:sam@globex.io",
      },
    ],
  },
  {
    ...sam,
    team: true,
    member: true,
    email: "sam@autumn.dev",
    accounts: [],
  },
  ...seedOwenPair(),
];
