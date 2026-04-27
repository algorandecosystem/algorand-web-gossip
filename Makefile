SHELL := /bin/bash
COMPOSE ?= docker compose

.PHONY: help install dev build typecheck lint up down logs ps rebuild clean \
        gw-up gw-down gw-logs gw-reload

help:
	@grep -E '^[a-zA-Z_-]+:.*?##' $(MAKEFILE_LIST) | awk 'BEGIN{FS=":.*?##"};{printf "  \033[36m%-18s\033[0m %s\n", $$1, $$2}'

# ---------- web (local) ----------

install: ## Install web deps
	cd web && bun install

dev: ## Run Next.js dev server
	cd web && bun run dev

build: ## Static-export the SPA (writes web/out)
	cd web && bun run build

typecheck:
	cd web && bun run typecheck

lint:
	cd web && bun run lint || true

# ---------- web (docker compose) ----------

up: ## Build & start the SPA container
	$(COMPOSE) up -d --build

down:
	$(COMPOSE) down

rebuild:
	$(COMPOSE) build --no-cache

logs:
	$(COMPOSE) logs -f --tail=200

ps:
	$(COMPOSE) ps

# ---------- gateway (separate compose) ----------

gw-up: ## Start the Caddy relay gateway
	$(COMPOSE) -f gateway/docker-compose.yml --project-directory gateway up -d

gw-down:
	$(COMPOSE) -f gateway/docker-compose.yml --project-directory gateway down

gw-logs:
	$(COMPOSE) -f gateway/docker-compose.yml --project-directory gateway logs -f --tail=200

gw-reload: ## Hot-reload Caddyfile without dropping connections
	$(COMPOSE) -f gateway/docker-compose.yml --project-directory gateway exec caddy \
		caddy reload --config /etc/caddy/Caddyfile

clean:
	rm -rf web/.next web/out web/node_modules
