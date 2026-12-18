import { TOO_MANY_REQUESTS_MESSAGE } from "@cartridge/controller-ui/utils";
import { describe, expect, it, vi } from "vitest";
import {
  isFinalApiError,
  isRateLimitError,
  retryWhenRateLimited,
} from "./rate-limit";

const rateLimited = () => new Error(TOO_MANY_REQUESTS_MESSAGE);

describe("retryWhenRateLimited", () => {
  it("retries a rate-limited request until it succeeds", async () => {
    const request = vi
      .fn()
      .mockRejectedValueOnce(rateLimited())
      .mockRejectedValueOnce(rateLimited())
      .mockResolvedValue("ok");

    await expect(
      retryWhenRateLimited(request, undefined, [0, 0, 0]),
    ).resolves.toBe("ok");
    expect(request).toHaveBeenCalledTimes(3);
  });

  it("gives up after the last wait", async () => {
    const request = vi.fn().mockRejectedValue(rateLimited());

    await expect(
      retryWhenRateLimited(request, undefined, [0, 0]),
    ).rejects.toThrow(TOO_MANY_REQUESTS_MESSAGE);
    expect(request).toHaveBeenCalledTimes(3);
  });

  it("does not retry other errors", async () => {
    const request = vi
      .fn()
      .mockRejectedValue(new Error("ent: controller not found"));

    await expect(retryWhenRateLimited(request, undefined, [0])).rejects.toThrow(
      "ent: controller not found",
    );
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("stops waiting when aborted", async () => {
    const controller = new AbortController();
    const request = vi.fn().mockRejectedValue(rateLimited());
    const pending = retryWhenRateLimited(request, controller.signal, [60_000]);

    controller.abort(new Error("aborted"));

    await expect(pending).rejects.toThrow("aborted");
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("recognises only the rate-limit message", () => {
    expect(isRateLimitError(rateLimited())).toBe(true);
    expect(isRateLimitError(new Error("Operation unavailable"))).toBe(false);
    expect(isRateLimitError("Too many requests")).toBe(false);
  });
});

describe("isFinalApiError", () => {
  it("treats refusals and rate limits as final", () => {
    expect(isFinalApiError(new Error("Operation unavailable"))).toBe(true);
    expect(isFinalApiError(rateLimited())).toBe(true);
  });

  it("leaves other errors retryable", () => {
    expect(isFinalApiError(new Error("Failed to fetch"))).toBe(false);
    expect(isFinalApiError(null)).toBe(false);
  });
});
