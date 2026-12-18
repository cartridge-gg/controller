import { afterEach, describe, expect, it, vi } from "vitest";
import {
  abortPendingWebauthn,
  installWebauthnAbort,
  resetWebauthnAbortForTests,
} from "./webauthn-abort";

// A credentials container whose requests wait until their signal fires, like
// a passkey prompt nobody answers.
function pendingContainer() {
  const seen: (AbortSignal | undefined)[] = [];
  const request = vi.fn(
    (options?: { signal?: AbortSignal }) =>
      new Promise<Credential | null>((_, reject) => {
        seen.push(options?.signal);
        options?.signal?.addEventListener("abort", () =>
          reject(options.signal?.reason),
        );
      }),
  );
  const container = {
    get: request,
    create: request,
  } as unknown as CredentialsContainer;
  return { container, request, seen };
}

describe("webauthn abort", () => {
  afterEach(() => resetWebauthnAbortForTests());

  it("calls off a passkey request that never answers", async () => {
    const { container } = pendingContainer();
    installWebauthnAbort(container);

    const request = container.get({
      publicKey: { challenge: new Uint8Array() },
    });
    abortPendingWebauthn();

    await expect(request).rejects.toMatchObject({ name: "AbortError" });
  });

  it("lets the next passkey request run after an abort", () => {
    const { container, seen } = pendingContainer();
    installWebauthnAbort(container);

    container
      .get({ publicKey: { challenge: new Uint8Array() } })
      .catch(() => {});
    abortPendingWebauthn();
    container.get({ publicKey: { challenge: new Uint8Array() } });

    expect(seen[0]?.aborted).toBe(true);
    expect(seen[1]?.aborted).toBe(false);
  });

  it("keeps the caller's own signal", async () => {
    const { container } = pendingContainer();
    installWebauthnAbort(container);
    const own = new AbortController();

    const request = container.get({
      publicKey: { challenge: new Uint8Array() },
      signal: own.signal,
    });
    own.abort(new DOMException("caller", "AbortError"));

    await expect(request).rejects.toMatchObject({ message: "caller" });
  });

  it("leaves requests that are not passkeys alone", () => {
    const { container, seen } = pendingContainer();
    installWebauthnAbort(container);

    container.get({ password: true } as CredentialRequestOptions);

    expect(seen[0]).toBeUndefined();
  });
});
