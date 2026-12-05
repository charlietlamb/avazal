import { createContext, type ReactNode, use, useState } from "react";

interface LogChainFocus {
  readonly focus: (chainId: string | undefined) => void;
  readonly focused: string | undefined;
}

const LogChainFocusContext = createContext<LogChainFocus | null>(null);

export function LogChainFocusProvider({
  children,
}: {
  readonly children: ReactNode;
}) {
  const [focused, focus] = useState<string | undefined>();
  return (
    <LogChainFocusContext value={{ focused, focus }}>
      {children}
    </LogChainFocusContext>
  );
}

export const useLogChainFocus = () => use(LogChainFocusContext);
