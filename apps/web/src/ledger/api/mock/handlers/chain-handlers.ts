import type { ChainRef, RefBasis } from "@/ledger/api/contract/chain";
import { found, type Handlers } from "@/ledger/api/mock/handler";
import { CHAIN_PARTICIPANTS } from "@/ledger/api/mock/seed/chains";

const BASIS: Readonly<Record<string, RefBasis>> = {
  fixes: "verified",
  contains: "verified",
  mentions: "derived",
};

export const chainHandlers = {
  "chains.list": (store, { q, state }) => ({
    items: store.chains.filter(
      (chain) =>
        (state === undefined || chain.state === state) &&
        (q === undefined ||
          `${chain.key} ${chain.title}`.toLowerCase().includes(q.toLowerCase()))
    ),
  }),
  "chains.get": (store, { id }) => {
    const summary = found(
      "chains.get",
      store.chains.find((chain) => chain.id === id),
      id
    );
    const subject = `linear:${summary.key}`;
    const items = store.events
      .filter(
        (event) =>
          event.subject === subject ||
          event.refs.some((ref) => ref.to === subject)
      )
      .toReversed();
    const refs: ChainRef[] = items.flatMap((event) =>
      event.refs
        .filter((ref) => ref.to === subject)
        .map((ref) => ({
          from: event.id,
          to: ref.to,
          rel: ref.rel,
          basis: BASIS[ref.rel] ?? "asserted",
        }))
    );
    return {
      ...summary,
      people: CHAIN_PARTICIPANTS[summary.id] ?? summary.people,
      items,
      refs,
      truncated: false,
    };
  },
} satisfies Partial<Handlers>;
