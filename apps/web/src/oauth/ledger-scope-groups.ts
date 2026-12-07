import {
  LEDGER_SCOPE_LABELS,
  type LedgerScope,
} from "@avazal/ledger/schema/oauth-scopes";
import {
  ClockIcon,
  EyeIcon,
  type Icon,
  LightningIcon,
  LinkSimpleIcon,
  PencilSimpleIcon,
  UsersIcon,
} from "@phosphor-icons/react";
import type { OAuthScope, OAuthScopeGroup } from "@/oauth/oauth-issuer";

const scope = (id: LedgerScope, icon: Icon): OAuthScope => ({
  icon,
  id,
  label: LEDGER_SCOPE_LABELS[id],
});

export const LEDGER_SCOPE_GROUPS: readonly OAuthScopeGroup[] = [
  { label: "Can view", scopes: [scope("ledger:read", EyeIcon)] },
  {
    label: "Can change",
    scopes: [
      scope("ledger:write", PencilSimpleIcon),
      scope("links:decide", LinkSimpleIcon),
      scope("triggers:write", LightningIcon),
      scope("people:link", UsersIcon),
    ],
  },
  { label: "Session", scopes: [scope("offline_access", ClockIcon)] },
];
