import { serverError, unauthorized, unreachable } from "./problem.js";
import { requestSignal } from "./signal.js";

const MAX_BYTES = 1_000_000;

/**
 * GET a JSON answer from a source. A network failure, a refused token and an error status each
 * become their own Problem. The body is capped so a wrong address can't fill memory.
 */
export async function getJson(url, { token, timeout, signal } = {}) {
  const origin = new URL(url).origin;
  let response;
  try {
    response = await fetch(url, {
      headers: {
        Accept: "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      credentials: "omit",
      referrerPolicy: "no-referrer",
      signal: signal ?? requestSignal(timeout),
    });
  } catch (error) {
    // A Cancel is the person's, not the server's: it must not look like a server that failed.
    if (error?.name === "AbortError") throw error;
    throw unreachable(origin, error?.message);
  }
  if (response.status === 401 || response.status === 403) {
    throw unauthorized(origin, `HTTP ${response.status}`);
  }
  if (!response.ok) throw serverError(origin, response.status, `HTTP ${response.status} ${url}`);
  const text = await response.text();
  if (text.length > MAX_BYTES) throw serverError(origin, response.status, "Answer too large");
  try {
    return JSON.parse(text);
  } catch {
    throw serverError(origin, response.status, "The answer was not JSON");
  }
}
