// Every failure the person can see is a Problem: a short title, one sentence, optional steps for
// what to do, and the technical detail kept aside. The page shows it in one place, with one pattern.

export class Problem extends Error {
  /**
   * @param {string} code      stable name, what tests and callers branch on
   * @param {string} title     bold first line
   * @param {string} message   one sentence
   * @param {{ steps?: string[], detail?: string, settings?: boolean, retry?: boolean }} [more]
   */
  constructor(code, title, message, more = {}) {
    super(more.detail || message);
    this.name = "Problem";
    this.code = code;
    this.title = title;
    this.text = message;
    this.steps = more.steps ?? [];
    this.detail = more.detail ?? "";
    this.settings = more.settings ?? false;
    this.retry = more.retry ?? true;
    this.status = more.status ?? 0; // the HTTP status behind it, when there is one
  }
}

const host = (value) => {
  try {
    return new URL(value).host;
  } catch {
    return String(value ?? "the server");
  }
};

export const badLink = () =>
  new Problem("bad-link", "Not a link", "Paste a YouTube video, playlist or channel link.", {
    retry: false,
  });

export const notYouTube = () =>
  new Problem(
    "not-youtube",
    "Not a YouTube link",
    "ypod plays YouTube videos, playlists and channels.",
    {
      retry: false,
    },
  );

export const offline = () =>
  new Problem("offline", "You're offline", "Connect to the internet and try again.");

export const tapToPlay = () =>
  new Problem("tap", "Tap to play", "Your browser wants a tap before it plays audio. Tap Play.", {
    retry: false,
  });

export const noAudio = () =>
  new Problem(
    "no-audio",
    "No audio to play",
    "This video has no audio your device can play. Try another one.",
    {
      retry: false,
    },
  );

export const noChannel = (detail) =>
  new Problem("no-channel", "Channel not found", "Check the link and try again.", { detail });

export const emptyList = () =>
  new Problem("empty", "Nothing to play", "That playlist or channel has no videos.", {
    retry: false,
  });

export const unreachable = (origin, detail) =>
  new Problem(
    "unreachable",
    "Can't reach the server",
    `${host(origin)} didn't answer. It may be down, offline or blocking this page.`,
    {
      steps: [
        "Check the address and that the server is running.",
        "A server on your own network needs an HTTPS address, for example through Tailscale or a tunnel.",
        "Its CORS settings must allow this page's address.",
      ],
      detail,
      settings: true,
    },
  );

export const unauthorized = (origin, detail) =>
  new Problem(
    "unauthorized",
    "The server refused the token",
    `${host(origin)} didn't accept the access token.`,
    {
      steps: ["Open Settings, remove this source and connect it again with the right token."],
      detail,
      settings: true,
      retry: false,
    },
  );

export const serverError = (origin, status, detail) =>
  new Problem(
    "server-error",
    "The server had a problem",
    `${host(origin)} answered with an error (${status}).`,
    {
      detail,
      settings: true,
      status,
    },
  );

/** The video, playlist or channel itself is gone, private or blocked: nothing wrong with the server. */
export const notFound = (detail) =>
  new Problem(
    "not-found",
    "Not available",
    "YouTube says that video, playlist or channel isn't available. It may be private, removed or blocked.",
    { detail, retry: false },
  );

export const allSourcesDown = (detail) =>
  new Problem(
    "all-down",
    "No server could play this",
    "The free servers are often down or blocked by YouTube.",
    {
      steps: [
        "For something dependable, connect your own relay in Settings.",
        "Or try again in a few minutes.",
      ],
      detail,
      settings: true,
    },
  );

export const unsupportedServer = (detail) =>
  new Problem(
    "unsupported",
    "Server not supported",
    "That address isn't a ypod relay or an Invidious server.",
    {
      steps: [
        "A ypod relay answers at /ypod.json.",
        "An Invidious server answers at /api/v1/stats and must allow browser access (CORS).",
      ],
      detail,
      retry: false,
    },
  );

export const badServer = () =>
  new Problem(
    "bad-server",
    "Not a server address",
    "Enter a domain such as relay.example.com or a link to its front page.",
    {
      retry: false,
    },
  );

export const sourceGone = () =>
  new Problem(
    "source-gone",
    "Source removed",
    "That source was removed. Choose another in Settings.",
    {
      settings: true,
      retry: false,
    },
  );

export const storageBlocked = () =>
  new Problem(
    "storage",
    "Storage is blocked",
    "ypod keeps sources and your place in this browser, and the browser won't let it.",
    {
      steps: ["Allow site data for this page, or leave private browsing."],
      retry: false,
    },
  );

export const cantPlay = (detail) =>
  new Problem(
    "cant-play",
    "Can't play this",
    "Your browser couldn't play that stream. Try again, or try another source in Settings.",
    {
      detail,
      settings: true,
    },
  );

export const generic = (detail) =>
  new Problem("generic", "Something went wrong", "Try again.", { detail });

/** Anything thrown becomes a Problem. */
export function asProblem(error) {
  if (error instanceof Problem) return error;
  if (error?.name === "NotAllowedError") return tapToPlay();
  if (error?.name === "NotSupportedError") return cantPlay(error.message);
  if (error?.name === "AbortError") return generic("Cancelled");
  if (typeof navigator !== "undefined" && navigator.onLine === false) return offline();
  return generic(error?.message);
}
