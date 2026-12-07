import { OAuthAvazalMark } from "@/components/oauth/oauth-avazal-mark";
import { OAuthFrame } from "@/components/oauth/oauth-frame";

const notice = (title: string, body: string) => (
  <OAuthFrame body={body} mark={<OAuthAvazalMark />} title={title} />
);

export const OAUTH_EXPIRED = notice(
  "This sign-in link has expired",
  "Go back to the app and connect again."
);

export const OAUTH_NO_WORKSPACE = notice(
  "You're not in a workspace yet",
  "Apps connect to a workspace. Join or create one in Avazal, then connect again."
);

export const OAUTH_LOADING = (
  <OAuthFrame
    mark={<span className="skeleton-block size-12 rounded-panel" />}
    title={<span className="skeleton-block inline-block h-7 w-64 rounded-sm" />}
  >
    <div aria-busy className="flex flex-col gap-7 pt-8">
      <span className="skeleton-block h-52 w-full rounded-md" />
      <span className="skeleton-block h-10 w-full rounded-md" />
    </div>
  </OAuthFrame>
);
