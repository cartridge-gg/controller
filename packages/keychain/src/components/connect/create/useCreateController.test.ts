import { act, renderHook, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import Controller from "@/utils/controller";
import { SIGNUP_DISABLED_MESSAGE } from "./signup";
import { useCreateController } from "./useCreateController";
import { fetchController } from "./utils";
import { abortPendingWebauthn } from "@/utils/webauthn-abort";

vi.mock("@/hooks/connection", () => ({
  useConnection: () => ({
    chainId: "SN_MAIN",
    webauthnPopup: { get: false, create: false },
    setIsNewController: () => {},
  }),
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
vi.mock("@/utils/webauthn-abort", () => ({ abortPendingWebauthn: vi.fn() }));
vi.mock("./utils", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./utils")>()),
  fetchController: vi.fn(),
}));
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

it("cancels a sign-in that has not finished and drops its outcome", async () => {
  let failLookup: (error: Error) => void = () => {};
  vi.mocked(fetchController).mockReturnValue(
    new Promise((_, reject) => {
      failLookup = reject;
    }),
  );
  const { result } = renderHook(() => useCreateController({}), {
    wrapper: MemoryRouter,
  });

  let submit: Promise<void> = Promise.resolve();
  act(() => {
    submit = result.current.handleSubmit("player", true, "webauthn");
  });
  await waitFor(() => expect(result.current.isLoading).toBe(true));

  act(() => result.current.cancelSubmit());
  expect(result.current.isLoading).toBe(false);
  expect(abortPendingWebauthn).toHaveBeenCalledTimes(1);

  await act(async () => {
    failLookup(new Error("Sign-in cancelled"));
    await submit.catch(() => {});
  });
  expect(result.current.isLoading).toBe(false);
  expect(result.current.error).toBeUndefined();
});
