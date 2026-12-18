export const TOO_MANY_REQUESTS_MESSAGE =
  "Too many requests. Please wait a few seconds and try again.";

export function fetchDataCreator(
  url: string,
  options?: {
    credentials?: RequestInit["credentials"];
    headers?: RequestInit["headers"];
  },
) {
  return async <TData, TVariables>(
    query: string,
    variables?: TVariables,
    signal?: AbortSignal,
  ): Promise<TData> => {
    const res = await fetch(url, {
      method: "POST",
      credentials: options?.credentials || "include",
      headers: {
        "Content-Type": "application/json",
        ...options?.headers,
      },
      body: JSON.stringify({
        query,
        variables,
      }),
      signal,
    });

    if (!res.ok && !res.headers.get("content-type")?.includes("json")) {
      throw new Error(
        res.status === 429
          ? TOO_MANY_REQUESTS_MESSAGE
          : `Request failed (HTTP ${res.status})`,
      );
    }

    const json = await res.json();

    if (json.errors) {
      const { message } = json.errors[0];
      throw new Error(message);
    }

    return json.data;
  };
}
