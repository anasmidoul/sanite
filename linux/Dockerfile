# "sanite serve" in a container, for the owner of the machine alone. docs/server.md says how to start it, and with which flags.
#   docker build --platform linux/amd64 -f linux/Dockerfile -t sanite .                    the real one
#   docker build --platform linux/amd64 -f linux/Dockerfile -t sanite-demo --target demo . the invented portal
FROM node:24-trixie-slim AS chrome
# Fonts: without them the pages of a report lack letters. The tool then refuses to show them.
RUN apt-get update -q \
 && apt-get install -qy --no-install-recommends ca-certificates curl xvfb xauth poppler-utils procps fonts-liberation fonts-dejavu-core fonts-urw-base35 \
 && curl -fsSL https://dl.google.com/linux/direct/google-chrome-stable_current_amd64.deb -o /tmp/chrome.deb \
 && apt-get install -qy --no-install-recommends /tmp/chrome.deb \
 && rm -rf /tmp/chrome.deb /var/lib/apt/lists/* \
 && mkdir -p /tmp/.X11-unix && chmod 1777 /tmp/.X11-unix
RUN useradd --create-home --uid 10001 sanite && install -d -o sanite -g sanite -m 700 /home/sanite/.cache/sanite-serve
WORKDIR /app
COPY package.json package-lock.json tsconfig.json tsconfig.build.json ./
EXPOSE 8787
STOPSIGNAL SIGTERM
HEALTHCHECK CMD curl -fsS http://127.0.0.1:8787/health || exit 1

FROM chrome AS demo
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY src src
COPY test test
USER sanite
ENTRYPOINT ["node", "test/demo.ts"]

FROM chrome AS build
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY src src
RUN npm run build && npm prune --omit=dev --ignore-scripts

FROM chrome
COPY --from=build /app/node_modules node_modules
COPY --from=build /app/dist dist
USER sanite
# Only which AI programs may come in, and a session while it is open.
VOLUME /home/sanite/.cache/sanite-serve
ENTRYPOINT ["node", "dist/main.js", "serve"]
