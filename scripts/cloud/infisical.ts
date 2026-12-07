const API = process.env.INFISICAL_API_URL ?? "https://app.infisical.com/api";

export interface InfisicalIdentity {
  readonly clientId?: string;
  readonly clientSecret?: string;
  readonly projectId: string;
  readonly proxyAuth?: boolean;
  readonly token?: string;
}

export interface InfisicalSecret {
  readonly secretKey: string;
  readonly secretValue: string;
}

export const hasCredentials = (identity: Partial<InfisicalIdentity>) =>
  Boolean(
    identity.projectId &&
      (identity.proxyAuth ||
        identity.token ||
        (identity.clientId && identity.clientSecret))
  );

const authorization = async (
  identity: InfisicalIdentity
): Promise<Record<string, string>> => {
  if (identity.proxyAuth) {
    return {};
  }
  if (identity.token) {
    return { Authorization: `Bearer ${identity.token}` };
  }
  const login = await fetch(`${API}/v1/auth/universal-auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      clientId: identity.clientId,
      clientSecret: identity.clientSecret,
    }),
  });
  if (!login.ok) {
    throw new Error(`Infisical login failed with ${login.status}`);
  }
  const { accessToken } = (await login.json()) as { accessToken: string };
  return { Authorization: `Bearer ${accessToken}` };
};

export const connect = async (identity: InfisicalIdentity) => {
  const headers = await authorization(identity);
  const get = async <A>(
    path: string,
    environment: string,
    query: Record<string, string>
  ) => {
    const url = new URL(`${API}${path}`);
    url.searchParams.set("workspaceId", identity.projectId);
    url.searchParams.set("environment", environment);
    for (const [name, value] of Object.entries(query)) {
      url.searchParams.set(name, value);
    }
    const response = await fetch(url, { headers });
    if (!response.ok) {
      throw new Error(
        `Infisical ${environment} ${path} read failed with ${response.status}`
      );
    }
    return (await response.json()) as A;
  };
  return {
    secrets: async (
      environment: string,
      secretPath: string,
      recursive = false
    ) =>
      (
        await get<{ secrets: InfisicalSecret[] }>(
          "/v3/secrets/raw",
          environment,
          {
            secretPath,
            recursive: String(recursive),
            expandSecretReferences: "true",
          }
        )
      ).secrets,
    folders: async (environment: string, path: string) =>
      (
        await get<{ folders: { name: string }[] }>("/v1/folders", environment, {
          path,
        })
      ).folders.map((folder) => folder.name),
  };
};
