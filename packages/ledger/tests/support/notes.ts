export interface NoteOptions {
  readonly actor?: string;
  readonly data?: Record<string, unknown>;
  readonly deliveryId?: string;
  readonly expects?: string | null;
  readonly leaseToken?: string;
  readonly logicalId?: string;
  readonly occurredAt?: string;
  readonly refs?: ReadonlyArray<{ to: string; rel: string }>;
  readonly subject?: string;
  readonly target?: string;
  readonly text?: string;
  readonly title?: string;
  readonly type?: string;
  readonly url?: string;
}

export const note = (n: number | string, options: NoteOptions = {}) => ({
  ...(options.logicalId ? { logicalId: options.logicalId } : {}),
  ...(options.deliveryId
    ? {
        delivery: {
          id: options.deliveryId,
          token: options.leaseToken ?? "lease",
        },
      }
    : {}),
  ...(options.expects === undefined ? {} : { expects: options.expects }),
  ...(options.target ? { target: options.target } : {}),
  refTier: "asserted" as const,
  basis: "writer",
  event: {
    type: options.type ?? "note.added",
    subject: options.subject ?? `note:${n}`,
    title: options.title ?? `note ${n}`,
    ...(options.text ? { text: options.text } : {}),
    ...(options.url ? { url: options.url } : {}),
    ...(options.occurredAt ? { occurredAt: options.occurredAt } : {}),
    ...(options.actor ? { actor: options.actor } : {}),
    ...(options.data ? { data: options.data } : {}),
    refs: options.refs ?? [],
  },
});

export const live = (sourceId: string, items: ReturnType<typeof note>[]) => ({
  sourceId,
  mode: "live" as const,
  items,
});

export const replay = (sourceId: string, items: ReturnType<typeof note>[]) => ({
  sourceId,
  mode: "replay" as const,
  items: items.map((item) => ({ ...item, expects: item.expects ?? null })),
});

export const minutesAgo = (minutes: number) =>
  new Date(Date.now() - minutes * 60_000).toISOString();
