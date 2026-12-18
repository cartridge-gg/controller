import { TOO_MANY_REQUESTS_MESSAGE } from "@cartridge/controller-ui/utils";

// The API refills its per-client budget at about one request per second, so a
// short wait is almost always enough.
export const RATE_LIMIT_RETRY_DELAYS_MS = [1000, 2000, 4000];

export function isRateLimitError(error: unknown): boolean {
  return error instanceof Error && error.message === TOO_MANY_REQUESTS_MESSAGE;
}

/**
 * Whether an API error will not go away by asking again soon: the Cartridge
 * API refuses every operation outside Controller sign-in, and rate-limits
 * per client.
 */
export function isFinalApiError(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.message.includes("Operation unavailable") || isRateLimitError(error))
  );
}

function wait(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason);
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal?.reason);
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

/**
 * Runs `request`, and runs it again after a short wait when the API answers
 * that the client is rate-limited. Any other error, an abort, or a rate limit
 * that outlasts the waits is thrown as is.
 */
export async function retryWhenRateLimited<T>(
  request: () => Promise<T>,
  signal?: AbortSignal,
  delaysMs: number[] = RATE_LIMIT_RETRY_DELAYS_MS,
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await request();
    } catch (error) {
      if (!isRateLimitError(error) || attempt >= delaysMs.length) {
        throw error;
      }
      await wait(delaysMs[attempt], signal);
    }
  }
}
