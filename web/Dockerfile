# BriefDesk web (Next.js). Multi-stage: install, build, then a small non-root runtime image.
#
# API_INTERNAL_URL is the api's URL (e.g. http://api.railway.internal:8000 or https://<api>.up.railway.app).
# It's needed at BUILD time, because next.config.ts bakes the /api/* rewrite into the build, and at
# RUN time for proxy.ts (the 404 check). Railway passes a service variable with the same name as a
# build arg automatically.
#   docker build --build-arg API_INTERNAL_URL=http://localhost:3101 -t briefdesk-web .
#   docker run -p 3000:3000 -e PORT=3000 briefdesk-web

# 1. Dependencies (cached while package-lock.json doesn't change)
FROM node:22-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

# 2. Build
FROM node:22-slim AS build
WORKDIR /app
ARG API_INTERNAL_URL
ENV API_INTERNAL_URL=${API_INTERNAL_URL} \
    NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN test -n "$API_INTERNAL_URL" || (echo "Set the API_INTERNAL_URL build arg (the api's URL)." && exit 1)
# git doesn't keep empty folders; make sure public/ exists for the runner's COPY.
RUN mkdir -p public && npm run build

# 3. Runtime: only what `next start` needs, running as the unprivileged "node" user.
# node_modules is copied whole (not pruned) so next.config.ts can always be loaded at start.
FROM node:22-slim AS runner
WORKDIR /app
ARG API_INTERNAL_URL
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    API_INTERNAL_URL=${API_INTERNAL_URL} \
    PORT=3000
COPY --from=build --chown=node:node /app/package.json /app/next.config.ts /app/tsconfig.json ./
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/public ./public
COPY --from=build --chown=node:node /app/.next ./.next
USER node
EXPOSE 3000
# Binds 0.0.0.0 and the PORT Railway injects (3000 when unset). Health check path: /healthz
CMD ["sh", "-c", "exec node_modules/.bin/next start -H 0.0.0.0 -p ${PORT:-3000}"]
