import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockOauthFetch } = vi.hoisted(() => ({ mockOauthFetch: vi.fn() }));

vi.mock("@cartridge/controller-ui/utils", () => ({
  fetchApiCreator: () => mockOauthFetch,
}));

vi.mock("./turnkey", () => ({
  getIframePublicKey: vi.fn(),
}));

import {
  LOGIN_ACCOUNT_NOT_FOUND_MESSAGE,
  LOGIN_METHOD_UNAVAILABLE_MESSAGE,
  SIGNUP_ENABLED,
} from "@/components/connect/create/signup";
import {
  fetchApi,
  getOrCreateTurnkeySuborg,
  getOrCreateWallet,
  oauthApiError,
} from "./turnkey_utils";

describe("oauthApiError", () => {
  it("reports a login method the API does not serve as unavailable", () => {
    for (const error of [
      new TypeError("Failed to fetch"),
      new Error("HTTP error 404: fault filter abort"),
      new Error("HTTP error 403: SMS sign-in is available by username only"),
      new Error("HTTP error 502: bad gateway"),
      new Error("HTTP error 503: unavailable"),
    ]) {
      expect((oauthApiError("suborgs", error) as Error).message).toBe(
        LOGIN_METHOD_UNAVAILABLE_MESSAGE,
      );
    }
  });

  it("keeps the 404 that means no SMS signer for a username", () => {
    const error = new Error("HTTP error 404: OTP not available");
    expect(oauthApiError("sms", error)).toBe(error);
  });

  it("keeps every other error", () => {
    for (const error of [
      new Error("HTTP error 400: Invalid or expired verification code"),
      new Error("HTTP error 429: Please try again later"),
      new Error("HTTP error 500: Failed to verify SMS code"),
      new DOMException("Aborted", "AbortError"),
    ]) {
      expect(oauthApiError("sms/verify", error)).toBe(error);
    }
  });
});

describe("login never creates a Turnkey account", () => {
  beforeEach(() => {
    mockOauthFetch.mockReset();
  });

  it("is tested with signups off", () => {
    expect(SIGNUP_ENABLED).toBe(false);
  });

  it("maps a failed endpoint through fetchApi", async () => {
    mockOauthFetch.mockRejectedValue(new TypeError("Failed to fetch"));
    await expect(fetchApi("suborgs", {})).rejects.toThrow(
      LOGIN_METHOD_UNAVAILABLE_MESSAGE,
    );
  });

  it("does not create a sub-organisation for an unknown social login", async () => {
    mockOauthFetch.mockResolvedValue({ organizationIds: [] });
    await expect(
      getOrCreateTurnkeySuborg("oidc-token", "alice", "google"),
    ).rejects.toThrow(LOGIN_ACCOUNT_NOT_FOUND_MESSAGE);
    expect(mockOauthFetch).toHaveBeenCalledTimes(1);
    expect(mockOauthFetch.mock.calls[0][0]).toBe("suborgs");
  });

  it("uses the sub-organisation that exists", async () => {
    mockOauthFetch.mockResolvedValue({ organizationIds: ["suborg-1"] });
    await expect(
      getOrCreateTurnkeySuborg("oidc-token", "alice", "discord"),
    ).resolves.toBe("suborg-1");
  });

  it("does not create a wallet in a sub-organisation that has none", async () => {
    const client = {
      getWallets: vi.fn().mockResolvedValue({ wallets: [] }),
      getWalletAccount: vi.fn(),
      createWallet: vi.fn(),
    };
    await expect(
      getOrCreateWallet("suborg-1", "alice", client as never),
    ).rejects.toThrow(LOGIN_ACCOUNT_NOT_FOUND_MESSAGE);
    expect(client.createWallet).not.toHaveBeenCalled();
  });

  it("returns the wallet that exists", async () => {
    const client = {
      getWallets: vi.fn().mockResolvedValue({ wallets: [{ walletId: "w" }] }),
      getWalletAccount: vi
        .fn()
        .mockResolvedValue({ account: { address: "0xabc" } }),
      createWallet: vi.fn(),
    };
    await expect(
      getOrCreateWallet("suborg-1", "alice", client as never),
    ).resolves.toBe("0xabc");
    expect(client.createWallet).not.toHaveBeenCalled();
  });
});
