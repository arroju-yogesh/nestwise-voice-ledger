import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { MoneyPrivacyProvider, PrivateValue, useMoneyPrivacy } from "@/components/money/privacy";

function Balance() {
  const { toggle } = useMoneyPrivacy();
  return <><button onClick={toggle}>Toggle amounts</button><PrivateValue>₹50,000</PrivateValue></>;
}

afterEach(cleanup);
describe("session-only amount privacy", () => {
  it("removes displayed amounts from the document and restores them on request", () => {
    render(<MoneyPrivacyProvider><Balance /></MoneyPrivacyProvider>);
    fireEvent.click(screen.getByRole("button"));
    expect(screen.queryByText("₹50,000")).toBeNull();
    expect(screen.getByLabelText("Amount hidden")).toBeTruthy();
    fireEvent.click(screen.getByRole("button"));
    expect(screen.getByText("₹50,000")).toBeTruthy();
  });
  it("does not carry hidden state into a new session", () => {
    const view = render(<MoneyPrivacyProvider><Balance /></MoneyPrivacyProvider>);
    fireEvent.click(screen.getByRole("button"));
    view.unmount();
    render(<MoneyPrivacyProvider><Balance /></MoneyPrivacyProvider>);
    expect(screen.getByText("₹50,000")).toBeTruthy();
  });
});