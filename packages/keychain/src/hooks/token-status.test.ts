import { describe, expect, it, vi } from "vitest";

vi.mock("@/hooks/connection", () => ({ useConnection: vi.fn() }));

import { combineTokensStatus } from "./token";

describe("combineTokensStatus", () => {
  it("shows RPC balances when the indexer query fails", () => {
    expect(
      combineTokensStatus("error", 0, { count: 2, isLoading: false }),
    ).toBe("success");
  });

  it("waits for RPC balances before calling a failed indexer an error", () => {
    expect(combineTokensStatus("error", 0, { count: 0, isLoading: true })).toBe(
      "loading",
    );
  });

  it("is an error when neither source has balances", () => {
    expect(
      combineTokensStatus("error", 0, { count: 0, isLoading: false }),
    ).toBe("error");
  });

  it("loads while the indexer loads and nothing is shown yet", () => {
    expect(
      combineTokensStatus("loading", 0, { count: 0, isLoading: true }),
    ).toBe("loading");
  });

  it("shows indexer balances", () => {
    expect(
      combineTokensStatus("success", 3, { count: 0, isLoading: false }),
    ).toBe("success");
  });
});
