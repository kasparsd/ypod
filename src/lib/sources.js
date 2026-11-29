import { invidious } from "./invidious/index.js";
import { badServer, Problem, unreachable, unsupportedServer } from "./problem.js";
import { relay } from "./relay/index.js";
import { serverOrigin } from "./url.js";

// A source is where audio comes from, the way an account is where a Fediverse action goes. Each type
// has a backend with the same shape:
//
//   resolve(source, id, { exclude })  -> { id, title, author, duration, audioUrl, expires, server }
//   list(source, parsed)              -> { title, items: [{ id, title }] }
//   health(source)                    -> { ok, note }
//   probe(origin)                     -> true when that address is this kind of server
//   mediaFailed(source, resolved)     -> origins to skip when trying again
//
// The page reaches them through backendFor(source) and knows no protocol.
const BACKENDS = { relay, invidious };

/** The built-in source: public Invidious servers found through the directory, with failover. */
export const PUBLIC = Object.freeze({
  id: "public",
  type: "invidious",
  pool: true,
  origin: "",
  label: "Public servers",
});

/** The backend a source uses, or undefined for a saved source of no known type. */
export const backendFor = (source) => BACKENDS[source?.type];

/** Public servers first in the list is no promise: they come last when someone connects their own. */
export const allSources = (saved) => [...saved, PUBLIC];

/** The source with this id among the saved ones and the built-in one. */
export const findSource = (saved, id) => allSources(saved).find((s) => s.id === id);

/**
 * Which kind of server lives at an address: a ypod relay first, then an Invidious server. A server
 * that answers but is neither is "not supported"; one that doesn't answer is "can't reach".
 */
export async function detect(input) {
  const origin = serverOrigin(input);
  if (!origin) throw badServer();
  let answered = false;
  let reachProblem;
  for (const type of ["relay", "invidious"]) {
    try {
      if (await BACKENDS[type].probe(origin)) return { type, origin };
      answered = true;
    } catch (error) {
      if (
        error instanceof Problem &&
        ["unsupported", "server-error", "unauthorized"].includes(error.code)
      ) {
        answered = true;
      } else reachProblem ??= error;
    }
  }
  if (answered) throw unsupportedServer(`${origin} answered, but not as a relay or Invidious.`);
  throw reachProblem ?? unreachable(origin);
}

/** A saved source for a server just detected. `token` is only for relays. */
export const makeSource = ({ type, origin }, token = "") => ({
  id: origin,
  type,
  origin,
  label: new URL(origin).host,
  ...(type === "relay" ? { token } : {}),
  health: null,
});
