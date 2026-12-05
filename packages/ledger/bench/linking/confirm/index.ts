import { fileURLToPath } from "node:url";
import type { Corpus } from "../corpus";
import {
  type ClaimStore,
  claimAttempt,
  localNonce,
  markOpened,
  publishedAttempts,
} from "./attempts";
import { buildConfirm } from "./build";
import { corpusHash } from "./seal";
import seal from "./seal.json";

const DEFAULT_STORE: ClaimStore = {
  attemptsDir: fileURLToPath(new URL("attempts", import.meta.url)),
  claimsDir: fileURLToPath(new URL(".claims", import.meta.url)),
  remote: "origin",
  publication: "hoplite/ledger-linking",
  watched: ["main"],
};

const gitHead = () =>
  new TextDecoder()
    .decode(Bun.spawnSync(["git", "rev-parse", "HEAD"]).stdout)
    .trim();

export interface UnsealOptions {
  readonly build?: () => Corpus;
  readonly head?: string;
  readonly now?: () => string;
  readonly reason: string;
  readonly sealSha256?: string;
  readonly store?: ClaimStore;
  readonly unseal: boolean;
  readonly who?: string;
}

export const loadConfirm = ({
  unseal,
  reason,
  store = DEFAULT_STORE,
  build = buildConfirm,
  sealSha256 = seal.sha256,
  head = gitHead(),
  now = () => new Date().toISOString(),
  who = Bun.env.USER ?? "unknown",
}: UnsealOptions): Corpus => {
  if (unseal !== true) {
    throw new Error("confirm is sealed: pass unseal: true with a reason");
  }
  if (!reason.trim()) {
    throw new Error("confirm unseal needs a reason");
  }
  const { record, others } = publishedAttempts(store, sealSha256);
  const nonce = localNonce(store, sealSha256);
  if (nonce === undefined) {
    if (record || others.length > 0) {
      throw new Error("confirm seal already claimed: cut a new seal first");
    }
    const path = claimAttempt(store, {
      at: now(),
      head,
      reason,
      sealSha256,
      who,
    });
    throw new Error(
      `confirm claim written to ${path}: commit and push it to ${store.remote}/${store.publication}, then rerun to open`
    );
  }
  if (record?.nonce !== nonce) {
    throw new Error(
      record
        ? "confirm seal was claimed by another checkout: cut a new seal first"
        : `confirm claim is not on ${store.remote}/${store.publication} yet: push it, then rerun`
    );
  }
  if (others.some((other) => other.nonce !== nonce)) {
    throw new Error(
      "a conflicting confirm claim exists on another branch: cut a new seal first"
    );
  }
  markOpened(store.claimsDir, sealSha256);
  const corpus = build();
  if (corpusHash(corpus) !== sealSha256) {
    throw new Error("confirm corpus does not match seal.json");
  }
  return corpus;
};
