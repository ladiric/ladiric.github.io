# The site statistics dashboard as a container, for a home server (e.g. Docker / Container Manager on a
# Synology). Built on this computer only, never published: `npm run stats:image` builds it and saves it as
# ladiric-stats.tar, to import on the server. See README.md here.
FROM node:22-alpine
WORKDIR /app
COPY tools/cv-stats/server.mjs tools/cv-stats/serve.mjs tools/cv-stats/index.html ./
COPY public/favicon-192.png assets/logo.png
COPY tools/pdf/fonts/SpaceGrotesk-Bold.ttf tools/pdf/fonts/Inter-Regular.ttf tools/pdf/fonts/Inter-SemiBold.ttf tools/pdf/fonts/JetBrainsMono-Regular.ttf tools/pdf/fonts/*OFL.txt tools/pdf/fonts/Inter-LICENSE.txt assets/
ENV NODE_ENV=production PORT=8080 ARCHIVE=/data/archive.json
VOLUME /data
EXPOSE 8080
HEALTHCHECK --interval=5m --timeout=5s CMD wget -qO- http://127.0.0.1:8080/health || exit 1
CMD ["node", "serve.mjs"]
