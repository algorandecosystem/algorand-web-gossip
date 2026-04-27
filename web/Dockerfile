# syntax=docker/dockerfile:1.7

FROM oven/bun:1-alpine AS build
WORKDIR /app

ARG NEXT_PUBLIC_RELAY_WS=wss://mainnet-gw.4160.nodely.dev/v1/mainnet-v1.0/gossip
ENV NEXT_PUBLIC_RELAY_WS=${NEXT_PUBLIC_RELAY_WS}

COPY package.json bun.lock* ./
RUN bun install
COPY tsconfig.json next.config.mjs next-env.d.ts ./
COPY src ./src
COPY public ./public
RUN bun run build

FROM nginx:1.27-alpine AS runtime
COPY --from=build /app/out /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
