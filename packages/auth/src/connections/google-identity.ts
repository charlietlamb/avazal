import type { BetterAuthPlugin } from "better-auth";

export const googleIdentity = {
  id: "google-identity",
  init: ({ socialProviders }) => ({
    context: {
      socialProviders: socialProviders.map((provider) =>
        provider.id === "google"
          ? {
              ...provider,
              async createAuthorizationURL(input) {
                const url = await provider.createAuthorizationURL({
                  ...input,
                  scopes: undefined,
                });
                url.searchParams.set("include_granted_scopes", "false");
                return url;
              },
            }
          : provider
      ),
    },
  }),
} satisfies BetterAuthPlugin;
