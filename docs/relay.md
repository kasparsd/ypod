# The ypod relay

A relay is a small server you run on a clean connection (your home network) so ypod can play YouTube audio dependably. The page talks to it the way FediTap talks to a person's own server: you connect it once in **Settings**, with its address and an access token.

Why a relay at all: YouTube sends no CORS headers, stream addresses are bound to the IP that asked for them, and it blocks datacenter and Cloudflare Worker addresses ([the probing notes](research/probing-2026-11-09.md)). A residential address works, so the relay has to run on one. The relay is `tools/relay/server.js`: Node 22 or later plus a `yt-dlp` binary, no other dependencies.

## Run it

```bash
export YPOD_TOKEN=$(openssl rand -hex 24)   # keep this; the page asks for it once
YPOD_ORIGINS=https://kasparsd.github.io npm run relay
```

Or with Docker (the image downloads yt-dlp and updates it on every start, because YouTube changes often):

```bash
cp .env.example .env    # set YPOD_TOKEN
docker compose up -d
```

The relay listens on `127.0.0.1:8787` and speaks plain HTTP. An HTTPS page can't call plain HTTP (mixed content), so put HTTPS in front of it, by any of:

- **Tailscale:** `tailscale serve --bg 8787` gives `https://<machine>.<tailnet>.ts.net`, reachable only from your devices.
- **Cloudflare Tunnel** (or any reverse proxy with a certificate) to `localhost:8787`. Set `YPOD_PUBLIC_URL` to the public address when the proxy rewrites the `Host` header.

Then in ypod open **Settings**, enter that address, and enter the token. A relay on the same device as the browser can be `http://localhost:8787`.

| Variable | Meaning |
|---|---|
| `YPOD_TOKEN` | Required, at least 16 characters. The page sends it as `Authorization: Bearer` |
| `YPOD_ORIGINS` | Page origins allowed to use the relay, comma separated. Default `https://kasparsd.github.io` |
| `YPOD_PUBLIC_URL` | The relay's HTTPS address when a proxy changes the host |
| `YPOD_SECRET` | Signs audio addresses. Random at every start; set it to keep addresses valid across restarts |
| `PORT`, `HOST` | Default `8787` and `127.0.0.1` |
| `YTDLP` | Path to the yt-dlp binary |

## Protocol (API 1)

Everything is a `GET`. Answers are JSON.

| Route | Auth | Answer |
|---|---|---|
| `/ypod.json` | none, CORS open to any page | `{ "name": "ypod-relay", "api": 1, "auth": "bearer" }`. How the page recognises a relay |
| `/v1/check` | Bearer | `{ "ok": true }`. Validates the token |
| `/v1/resolve?id=<video id>` | Bearer | `{ id, title, author, duration, channelId, audioUrl, expires }`. `audioUrl` is on the relay's own origin, signed and good for six hours; `expires` is in milliseconds; `channelId` (`UC…`, empty when unknown) lets the page offer more from the channel |
| `/v1/list?list=<playlist id>` or `?channel=<@handle or channel/UC…>` | Bearer | `{ title, items: [{ id, title, author, duration }] }`, at most 200; a channel lists its recent uploads, newest first |
| `/v1/audio?id&exp&sig` | the signature | The audio, with `Range` support. Requests are made to YouTube in bounded 4 MB ranges, because open-ended ranges are throttled |

The audio route takes a signed address instead of a header because an `<audio>` element can't send one. The signature covers the video id and the expiry, so an address can't be reused for another video or after it expires.

Errors are `{ "error": "…" }` with `401` (token), `403` (page not allowed or address expired), `400` (bad input) or `502` (yt-dlp failed).

## Security

- The token is the only credential. The page keeps it in local storage next to the sources, like FediTap keeps account tokens; any script on the page's origin could read it, which is one more reason for [a dedicated origin](roadmap.md). Use a long random token and revoke it by restarting with another.
- The relay only answers pages listed in `YPOD_ORIGINS` (and any client that sends no `Origin`, which needs the token anyway). `Access-Control-Allow-Origin` echoes an allowed origin, never `*`, except on `/ypod.json`.
- Ids and handles are validated against strict patterns, yt-dlp is started without a shell, and the address always follows `--`, so input can't become an option.
- The page refuses a relay whose `audioUrl` is on another origin.
- There is no rate limit. Keep the relay off the public internet when you can (Tailscale), or put a limit in the proxy.

## Upkeep

yt-dlp is the part that breaks. When playback fails with a `502` that names yt-dlp, update it (`yt-dlp -U`, or restart the container). Using it to fetch YouTube audio may go against YouTube's terms of service; this is for personal listening, at your own risk.
