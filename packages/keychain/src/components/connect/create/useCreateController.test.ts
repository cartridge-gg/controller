import { renderHook, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import Controller from "@/utils/controller";
import { SIGNUP_DISABLED_MESSAGE } from "./signup";
import { useCreateController } from "./useCreateController";

vi.mock("@/hooks/connection", () => ({
  useConnection: () => ({ chainId: "SN_MAIN" }),
}));
vi.mock("@/context/toast", () => ({ useToast: () => ({}) }));
vi.mock("@/hooks/wallets", () => ({
  useWallets: () => ({ supportedWalletsForAuth: [] }),
}));
vi.mock("@/hooks/route", () => ({
  useRouteCallbacks: vi.fn(),
  useRouteCompletion: vi.fn(),
}));
vi.mock("@/utils/controller", () => ({ default: { login: vi.fn() } }));
vi.mock("@/wallets/social/turnkey", () => ({
  TurnkeyWallet: class {
    async handleRedirect() {
      return {
        account: "0x123",
        username: "pending-user",
        socialProvider: "google",
        isSignup: true,
        chainId: "SN_MAIN",
        rpcUrl: "https://rpc.example.com",
      };
    }
  },
}));

const originalUrl = window.location.href;

afterEach(() => {
  window.history.replaceState({}, "", originalUrl);
  vi.unstubAllGlobals();
});

it("blocks an in-flight OAuth signup before controller login and registration", async () => {
  vi.stubGlobal("keychain_wallets", { addEmbeddedWallet: vi.fn() });
  window.history.replaceState({}, "", "?code=pending&state=signup");

  const { result } = renderHook(() => useCreateController({}), {
    wrapper: MemoryRouter,
  });

  await waitFor(() =>
    expect(result.current.error?.message).toBe(SIGNUP_DISABLED_MESSAGE),
  );
  expect(Controller.login).not.toHaveBeenCalled();
});
