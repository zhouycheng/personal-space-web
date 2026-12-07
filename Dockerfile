# Build the static site for local images.
ARG SITE_SOURCE=local-site
FROM node:26.9.0-bookworm-slim AS builder

WORKDIR /app

COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci
COPY . .
RUN npm run build

# Local builds use this stage; CI can select its verified site context instead.
FROM scratch AS local-site
COPY --from=builder /app/dist/ /

FROM ${SITE_SOURCE} AS site

FROM node:26.9.0-bookworm-slim AS runner

WORKDIR /app

COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --omit=dev

COPY --from=site / ./dist
COPY scripts/presence.mjs scripts/preview.mjs ./scripts/

ENV HOST=0.0.0.0
ENV PORT=4321
ENV NODE_ENV=production

EXPOSE 4321

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:4321/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "scripts/preview.mjs"]
