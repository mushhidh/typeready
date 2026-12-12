FROM node:26-bookworm-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ARG TYPEREADY_RELEASE=v1
# Prisma generation validates the URL format without connecting to the database.
RUN DATABASE_URL=postgresql://build:build@localhost:5432/build \
    NEXT_PUBLIC_TYPEREADY_RELEASE="$TYPEREADY_RELEASE" npm run build
RUN npm prune --omit=dev

FROM node:26-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOST=0.0.0.0 PORT=3000
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/.next ./.next
COPY --from=build --chown=node:node /app/public ./public
COPY --from=build --chown=node:node /app/app.js /app/next.config.ts /app/tsconfig.json /app/package.json ./
COPY --from=build --chown=node:node /app/config/postgres.ts ./config/postgres.ts
COPY --from=build --chown=node:node /app/scripts/set-admin.mjs ./scripts/set-admin.mjs
COPY --from=build --chown=node:node /app/scripts/migrate.mjs /app/scripts/migration-baseline.mjs /app/scripts/migration-sql.mjs ./scripts/
COPY --from=build --chown=node:node /app/database ./database
USER node
EXPOSE 3000
CMD ["node", "app.js"]
