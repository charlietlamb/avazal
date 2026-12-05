import type { AccountPort } from "@/ledger/api/contract/account";
import { showsSampleData } from "@/ledger/api/ledger";
import { sampleAccount } from "@/ledger/api/sample-account";
import { membersAccount } from "@/lib/ledger-account/members-account";
import { profileAccount } from "@/lib/ledger-account/profile-account";
import { workspaceSettingsAccount } from "@/lib/ledger-account/workspace-settings-account";

const workspaceAccount: AccountPort = {
  ...membersAccount,
  ...profileAccount,
  ...workspaceSettingsAccount,
};

export const account: AccountPort = showsSampleData
  ? sampleAccount
  : workspaceAccount;
