FROM node:26-alpine AS build
RUN npm install -g --allow-scripts=pnpm pnpm@12.26.0
WORKDIR /repo

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json ./
COPY apps/web-next/package.json apps/web-next/
COPY apps/web/package.json apps/web/
COPY packages/config/package.json packages/config/
COPY packages/shared/package.json packages/shared/
COPY packages/validation/package.json packages/validation/
RUN pnpm install --frozen-lockfile --filter "@rqc/web-next..." --filter "@rqc/web..."

COPY packages ./packages
COPY apps/web/src ./apps/web/src
COPY apps/web-next ./apps/web-next

ARG API_ORIGIN=http://api:3001
ARG NEXT_PUBLIC_API_BASE_URL=/api/v1
ARG NEXT_PUBLIC_APP_ENV=preview
ENV API_ORIGIN=$API_ORIGIN \
    NEXT_PUBLIC_API_BASE_URL=$NEXT_PUBLIC_API_BASE_URL \
    NEXT_PUBLIC_APP_ENV=$NEXT_PUBLIC_APP_ENV
RUN pnpm --filter @rqc/shared build
RUN pnpm --filter @rqc/validation build
RUN pnpm --filter @rqc/web-next build

FROM node:26-alpine AS runtime
ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0
WORKDIR /app
COPY --from=build --chown=node:node /repo/apps/web-next/.next/standalone ./
COPY --from=build --chown=node:node /repo/apps/web-next/.next/static ./apps/web-next/.next/static
COPY --from=build --chown=node:node /repo/apps/web-next/public ./apps/web-next/public
WORKDIR /app/apps/web-next
USER node
EXPOSE 3000
CMD ["node", "server.js"]
