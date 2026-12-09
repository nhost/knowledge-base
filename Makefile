PROJECT := knowledge-base
HTTP_PORT := 9543
POSTGRES_PORT := 5437

# The folder of pages that content and load-content read.
CONTENT ?= samples


.PHONY: help
help:  ## Show this help
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | \
		awk 'BEGIN {FS = ":.*?## "}; {printf "\033[36m%-18s\033[0m %s\n", $$1, $$2}'


.PHONY: install
install:  ## Install the workspace packages
	pnpm install --frozen-lockfile


.PHONY: lint
lint:  ## Lint and check formatting with Biome
	pnpm exec biome check .


.PHONY: format
format:  ## Format and apply safe lint fixes with Biome
	pnpm exec biome check --write .


.PHONY: typecheck
typecheck:  ## Type-check every workspace package
	pnpm -r typecheck


.PHONY: test
test:  ## Run every workspace package's tests
	pnpm -r test


.PHONY: check-content-untracked
check-content-untracked:  ## Fail when Git tracks anything under content/
	@if [ -n "$$(git ls-files content)" ]; then \
		git ls-files content >&2; \
		echo "content/ holds a deployment's pages and must stay untracked." >&2; \
		exit 1; \
	fi
	@echo "content/ is untracked."


.PHONY: check
check: lint typecheck test check-content-untracked  ## Lint, type checks, tests and the content/ guard


.PHONY: secrets
secrets:  ## Write .secrets from .secrets.example, generating a JWT key pair once
	node scripts/write-secrets.ts


.PHONY: up
up: secrets  ## Start the local stack as knowledge-base on 9543 and 5437
	nhost --project-name $(PROJECT) up \
		--http-port $(HTTP_PORT) --postgres-port $(POSTGRES_PORT)


.PHONY: down
down:  ## Stop the local stack and delete its volumes
	nhost --project-name $(PROJECT) down --volumes


.PHONY: seed
seed:  ## Apply nhost/seeds to the running stack: users, roles, scopes and site title
	KB_HTTP_PORT=$(HTTP_PORT) node scripts/seed.ts


.PHONY: content
content:  ## Compile CONTENT (default samples) into its bundle.json
	node scripts/build-content.ts $(CONTENT)
	pnpm exec biome format --write --vcs-use-ignore-file=false $(CONTENT)/bundle.json


.PHONY: load-content
load-content:  ## Load CONTENT (default samples) into the running stack
	KB_HTTP_PORT=$(HTTP_PORT) node scripts/load-content.ts $(CONTENT)


.PHONY: check-metadata
check-metadata:  ## Fail when the running stack's Hasura metadata is inconsistent
	KB_HTTP_PORT=$(HTTP_PORT) node scripts/check-metadata.ts


.PHONY: check-permissions
check-permissions:  ## Check the visibility and write rules for every role; needs seed and the samples loaded
	KB_HTTP_PORT=$(HTTP_PORT) node scripts/check-permissions.ts


.PHONY: frontend
frontend:  ## Start the frontend dev server on 4200
	pnpm -C frontend dev
