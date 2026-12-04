export interface WatchedRun {
  readonly connectionId: string | null;
  readonly cursor: string | null;
  readonly externalId: string | null;
  readonly harness: string;
  readonly id: string;
  readonly organizationId: string;
}
