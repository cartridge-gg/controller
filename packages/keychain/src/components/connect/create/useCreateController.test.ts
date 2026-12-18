import { act, renderHook, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import Controller from "@/utils/controller";
import { SIGNUP_DISABLED_MESSAGE } from "./signup";
import { useCreateController } from "./useCreateController";
import { fetchController } from "./utils";
import { abortPendingWebauthn } from "@/utils/webauthn-abort";
import { openPopupAuth } from "@/utils/connection/popup";

const connection = vi.hoisted(() => ({
  webauthnPopup: { get: false, create: false },
  setController: vi.fn(),
}));
vi.mock("@/hooks/connection", () => ({
  useConnection: () => ({
    chainId: "SN_MAIN",
    webauthnPopup: connection.webauthnPopup,
    setController: connection.setController,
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
vi.mock("@/utils/controller", () => ({
  default: { login: vi.fn(), importState: vi.fn() },
}));
vi.mock("@/utils/connection/popup", () => ({ openPopupAuth: vi.fn() }));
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
  connection.webauthnPopup = { get: false, create: false };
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

it("does not ask for a passkey when the lookup returns after a cancel", async () => {
  vi.mocked(Controller.login).mockClear();
  let finishLookup: (value: unknown) => void = () => {};
  vi.mocked(fetchController).mockReturnValue(
    new Promise((resolve) => {
      finishLookup = resolve as (value: unknown) => void;
    }) as ReturnType<typeof fetchController>,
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

  const lookupSignal = vi.mocked(fetchController).mock.calls.at(-1)?.[2];
  expect(lookupSignal?.aborted).toBe(true);

  await act(async () => {
    finishLookup({
      controller: {
        accountID: "player",
        address: "0x1",
        constructorCalldata: ["0x2"],
        signers: [
          {
            metadata: {
              __typename: "WebauthnCredentials",
              webauthn: [{ id: "credential", publicKey: "key" }],
            },
          },
        ],
      },
    });
    await submit.catch(() => {});
  });

  expect(Controller.login).not.toHaveBeenCalled();
  expect(result.current.error).toBeUndefined();
});

it("does not sign in when the passkey popup answers after a cancel", async () => {
  connection.webauthnPopup = { get: true, create: true };
  let answerPopup: (value: unknown) => void = () => {};
  vi.mocked(openPopupAuth).mockReturnValue(
    new Promise((resolve) => {
      answerPopup = resolve as (value: unknown) => void;
    }) as ReturnType<typeof openPopupAuth>,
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

  const popupSignal = vi.mocked(openPopupAuth).mock.calls.at(-1)?.[0].signal;
  expect(popupSignal?.aborted).toBe(true);

  await act(async () => {
    answerPopup({ state: {}, sessionToken: null });
    await submit.catch(() => {});
  });

  expect(Controller.importState).not.toHaveBeenCalled();
  expect(connection.setController).not.toHaveBeenCalled();
  expect(result.current.error).toBeUndefined();
});
