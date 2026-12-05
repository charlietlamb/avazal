import { type ComponentType, createContext } from "react";

interface AccountSwitcherProps {
  readonly className?: string;
  readonly rowClassName?: string;
}

export interface AccountActions {
  readonly Switcher: ComponentType<AccountSwitcherProps>;
  readonly signOut: () => Promise<void>;
}

export const AccountContext = createContext<AccountActions | null>(null);
