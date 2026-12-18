// The Controller wasm asks for passkey signatures itself, with no way to call
// them off: when the browser's prompt never answers, closing the keychain's
// pending view would leave that request open, and the browser refuses a new
// one while it is. Every WebAuthn request made in the keychain is given a
// signal that abortPendingWebauthn() fires.

let controller = new AbortController();
let installed = false;

type CredentialRequest = (
  options?: CredentialRequestOptions | CredentialCreationOptions,
) => Promise<Credential | null>;

function withAbortSignal<T extends { signal?: AbortSignal }>(
  options: T | undefined,
): T {
  const signal = controller.signal;
  const own = options?.signal;
  return {
    ...(options as T),
    signal:
      own && typeof AbortSignal.any === "function"
        ? AbortSignal.any([own, signal])
        : (own ?? signal),
  };
}

export function installWebauthnAbort(
  container: CredentialsContainer | undefined = globalThis.navigator
    ?.credentials,
): void {
  if (installed || !container) return;
  installed = true;

  const get = container.get.bind(container) as CredentialRequest;
  const create = container.create.bind(container) as CredentialRequest;

  container.get = (options?: CredentialRequestOptions) =>
    get(options?.publicKey ? withAbortSignal(options) : options);
  container.create = (options?: CredentialCreationOptions) =>
    create(options?.publicKey ? withAbortSignal(options) : options);
}

/** Calls off the passkey request in progress, if any. */
export function abortPendingWebauthn(): void {
  controller.abort(new DOMException("Sign-in cancelled", "AbortError"));
  controller = new AbortController();
}

/** For tests only. */
export function resetWebauthnAbortForTests(): void {
  installed = false;
  controller = new AbortController();
}
