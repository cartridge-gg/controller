import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { ACCOUNT_NOT_FOUND_MESSAGE } from "./signup";
import { useUsernameValidation } from "./useUsernameValidation";

const fetchController = vi.fn();

vi.mock("@/hooks/connection", () => ({
  useConnection: () => ({ chainId: "SN_MAIN" }),
}));
vi.mock("./utils", () => ({
  fetchController: (...args: unknown[]) => fetchController(...args),
}));

beforeEach(() => {
  fetchController.mockReset();
});

it("says no Controller was found for an unknown username", async () => {
  fetchController.mockRejectedValue(new Error("ent: controller not found"));

  const { result } = renderHook(() => useUsernameValidation("matalaone"));

  await waitFor(() => expect(result.current.status).toBe("invalid"));
  expect(result.current.error?.message).toBe(ACCOUNT_NOT_FOUND_MESSAGE);
});

it("accepts an existing username", async () => {
  fetchController.mockResolvedValue({ controller: { signers: [] } });

  const { result } = renderHook(() => useUsernameValidation("mataleone"));

  await waitFor(() => expect(result.current.status).toBe("valid"));
  expect(result.current.exists).toBe(true);
});
