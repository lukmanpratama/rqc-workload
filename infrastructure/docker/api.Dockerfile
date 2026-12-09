FROM node:26-alpine AS build
RUN npm install -g --allow-scripts=pnpm pnpm@12.26.0
WORKDIR /repo

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json ./
COPY apps/api/package.json apps/api/
COPY packages/config/package.json packages/config/
COPY packages/shared/package.json packages/shared/
COPY packages/validation/package.json packages/validation/
RUN pnpm install --frozen-lockfile --filter "@rqc/api..."

COPY packages ./packages
COPY apps/api ./apps/api
RUN pnpm --filter "@rqc/api..." build
RUN pnpm --filter @rqc/api deploy --prod --legacy /out

FROM node:26-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build --chown=node:node /out ./
# Foto defect; dibuat di sini agar volume yang dipasang dimiliki user node.
RUN mkdir -p storage/uploads && chown -R node:node storage
USER node
EXPOSE 3001
CMD ["node", "dist/main.js"]
