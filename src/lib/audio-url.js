const SAFETY = 120_000; // use a stream address again only if it has at least two more minutes
const FALLBACK = 5 * 3600 * 1000; // signed addresses last hours; assume five when none says

/** When a signed stream address stops working (its `expire` seconds, else a guess), in ms. */
export function expiryOf(audioUrl, now = Date.now()) {
  try {
    const expire = Number(
      new URL(audioUrl).searchParams.get("expire") ?? new URL(audioUrl).searchParams.get("exp"),
    );
    if (Number.isFinite(expire) && expire > 1_000_000_000) return expire * 1000;
  } catch {
    // keep the guess
  }
  return now + FALLBACK;
}

/** True when a resolved item can still be played without asking its source again. */
export function fresh(resolved, now = Date.now()) {
  return Boolean(resolved?.audioUrl) && resolved.expires - now > SAFETY;
}
