# The ypod relay: Node plus the standalone yt-dlp binary. Build from the repository root:
#   docker build -f tools/relay/Dockerfile -t ypod-relay .
FROM node:24-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl \
  && rm -rf /var/lib/apt/lists/* \
  && curl -fsSL https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_linux -o /usr/local/bin/yt-dlp \
  && chmod +x /usr/local/bin/yt-dlp
WORKDIR /app
COPY tools/relay/server.js ./server.js
COPY tools/relay/entrypoint.sh ./entrypoint.sh
USER node
ENV HOST=0.0.0.0 PORT=8787
EXPOSE 8787
ENTRYPOINT ["./entrypoint.sh"]
