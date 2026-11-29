#!/bin/sh
# YouTube changes often and yt-dlp follows. Update it at start (the binary may only replace itself
# when it can write to its own file, so a failure here is not an error), then run the relay.
yt-dlp -U >/dev/null 2>&1 || true
exec node server.js
