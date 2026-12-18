import { afterEach, describe, expect, it, vi } from "vitest";
import { openPopupAuth, parseTrustedAuthContext } from "./popup";

const KEYCHAIN_ORIGIN = "https://x.cartridge.gg";
const CHANNEL = "channel-123";

// Stand-in window references; parseTrustedAuthContext only compares identity.
const opener = {} as Window;
const other = {} as Window;

function authContextEvent(
  overrides: Partial<MessageEvent> & { data?: unknown } = {},
): MessageEvent {
  return {
    origin: KEYCHAIN_ORIGIN,
    source: opener,
    data: {
      type: "auth-context",
      channelId: CHANNEL,
      origin: "https://www.deathmountain.gg",
    },
    ...overrides,
  } as MessageEvent;
}

describe("parseTrustedAuthContext", () => {
  const opts = {
    channelId: CHANNEL,
    expectedOrigin: KEYCHAIN_ORIGIN,
    opener,
  };

  it("accepts a trusted auth-context from the opener and returns its origin", () => {
    expect(parseTrustedAuthContext(authContextEvent(), opts)).toBe(
      "https://www.deathmountain.gg",
    );
  });

  it("rejects a message from a cross-origin sender", () => {
    // A page that opens /auth directly is cross-origin; its messages must not be
    // trusted to supply the app origin.
    expect(
      parseTrustedAuthContext(
        authContextEvent({ origin: "https://evil.com" }),
        opts,
      ),
    ).toBeNull();
  });

  it("rejects a message whose source is not the opener", () => {
    expect(
      parseTrustedAuthContext(authContextEvent({ source: other }), opts),
    ).toBeNull();
  });

  it("rejects a message for a different channel", () => {
    expect(
      parseTrustedAuthContext(
        authContextEvent({
          data: {
            type: "auth-context",
            channelId: "other-channel",
            origin: "https://www.deathmountain.gg",
          },
        }),
        opts,
      ),
    ).toBeNull();
  });

  it("rejects a message of the wrong type", () => {
    expect(
      parseTrustedAuthContext(
        authContextEvent({
          data: { type: "auth-ack", channelId: CHANNEL },
        }),
        opts,
      ),
    ).toBeNull();
  });

  it("rejects a message with a missing or empty origin", () => {
    expect(
      parseTrustedAuthContext(
        authContextEvent({
          data: { type: "auth-context", channelId: CHANNEL, origin: "" },
        }),
        opts,
      ),
    ).toBeNull();
  });

  it("rejects when there is no opener", () => {
    expect(
      parseTrustedAuthContext(authContextEvent(), { ...opts, opener: null }),
    ).toBeNull();
  });
});

describe("openPopupAuth", () => {
  afterEach(() => vi.restoreAllMocks());

  function stubPopup() {
    const popup = {
      closed: false,
      close: vi.fn(() => {
        popup.closed = true;
      }),
      focus: vi.fn(),
      postMessage: vi.fn(),
    };
    vi.spyOn(window, "open").mockReturnValue(popup as unknown as Window);
    return popup;
  }

  it("closes the popup and rejects when cancelled", async () => {
    const popup = stubPopup();
    const attempt = new AbortController();

    const auth = openPopupAuth({ action: "login", signal: attempt.signal });
    attempt.abort(new DOMException("Sign-in cancelled", "AbortError"));

    await expect(auth).rejects.toMatchObject({ name: "AbortError" });
    expect(popup.close).toHaveBeenCalled();
  });

  it("opens a new popup after a cancelled one", async () => {
    stubPopup();
    const first = new AbortController();
    const auth = openPopupAuth({ action: "login", signal: first.signal });
    first.abort(new DOMException("Sign-in cancelled", "AbortError"));
    await auth.catch(() => {});

    const second = stubPopup();
    const next = new AbortController();
    const retry = openPopupAuth({ action: "login", signal: next.signal });
    expect(window.open).toHaveBeenCalledTimes(1);
    expect(second.focus).not.toHaveBeenCalled();

    next.abort(new DOMException("Sign-in cancelled", "AbortError"));
    await retry.catch(() => {});
  });

  it("does not open a popup for an attempt already cancelled", async () => {
    stubPopup();
    const attempt = new AbortController();
    attempt.abort(new DOMException("Sign-in cancelled", "AbortError"));

    await expect(
      openPopupAuth({ action: "login", signal: attempt.signal }),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(window.open).not.toHaveBeenCalled();
  });
});
