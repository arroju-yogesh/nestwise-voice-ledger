import { createContext, useContext, useState, type ReactNode } from "react";

const PrivacyContext = createContext({ hidden: false, toggle: () => {} });

export function MoneyPrivacyProvider({ children }: { children: ReactNode }) {
  const [hidden, setHidden] = useState(false);
  return <PrivacyContext.Provider value={{ hidden, toggle: () => setHidden((value) => !value) }}>{children}</PrivacyContext.Provider>;
}

export const useMoneyPrivacy = () => useContext(PrivacyContext);

export function PrivateValue({ children }: { children: ReactNode }) {
  const { hidden } = useMoneyPrivacy();
  return <span className="break-words tabular-nums">{hidden ? <span aria-label="Amount hidden">₹••••</span> : children}</span>;
}