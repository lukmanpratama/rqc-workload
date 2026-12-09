FROM node:26-alpine AS build
RUN npm install -g --allow-scripts=pnpm pnpm@12.26.0
WORKDIR /repo

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json ./
COPY apps/web/package.json apps/web/
COPY packages/config/package.json packages/config/
COPY packages/shared/package.json packages/shared/
COPY packages/validation/package.json packages/validation/
RUN pnpm install --frozen-lockfile --filter "@rqc/web..."

COPY packages ./packages
COPY apps/web ./apps/web

ARG VITE_APP_NAME
ARG VITE_API_BASE_URL
ARG VITE_APP_ENV
ENV VITE_APP_NAME=$VITE_APP_NAME \
    VITE_API_BASE_URL=$VITE_API_BASE_URL \
    VITE_APP_ENV=$VITE_APP_ENV
RUN pnpm --filter "@rqc/web..." build

FROM nginx:stable-alpine AS runtime
COPY infrastructure/nginx/web.conf /etc/nginx/conf.d/default.conf
COPY --from=build /repo/apps/web/dist /usr/share/nginx/html
EXPOSE 80
