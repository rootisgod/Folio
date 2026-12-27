FROM node:24-bookworm-slim AS build
WORKDIR /build
COPY . .
# The release ZIP already contains the blank, compiled runtime.
RUN if [ -f build.mjs ]; then npm ci --no-audit --no-fund && node build.mjs --server; \
    else mkdir -p output/server && cp Folio.html server.js package.json output/server/; fi

FROM node:24-bookworm-slim
WORKDIR /app
COPY --from=build /build/output/server/Folio.html /build/output/server/server.js /build/output/server/package.json ./
RUN mkdir /data && chown node:node /data
USER node
ENV FOLIO_HOST=0.0.0.0 FOLIO_DATA_DIR=/data
VOLUME /data
EXPOSE 4317
CMD ["node", "server.js"]
