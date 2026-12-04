export interface OAuthIssuer {
  readonly id: string;
  readonly post: (path: string, body: object) => Promise<unknown>;
  readonly scopeLabels: Readonly<Record<string, string>> | null;
  readonly setActive: (organizationId: string) => Promise<unknown>;
  readonly signIn: () => void;
}
