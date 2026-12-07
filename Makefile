.PHONY: init up down build logs ps seed migrate shell test frontend-test e2e demo frontend-dev backend-dev clean

init:
	@test -f .env || cp .env.example .env
	@echo "Created .env from .env.example"

up: init
	docker compose up --build -d

down:
	docker compose down

build:
	docker compose build

logs:
	docker compose logs -f

ps:
	docker compose ps

demo: up
	docker compose exec nexus-backend python -m app.db.seed

seed:
	docker compose exec nexus-backend python -m app.db.seed

migrate:
	docker compose exec nexus-backend alembic upgrade head

shell:
	docker compose exec nexus-backend bash

test:
	docker compose exec nexus-backend pytest

frontend-test:
	cd frontend && npm run typecheck && npm run lint && npm run build

e2e:
	cd frontend && npx playwright install chromium && npm run test:e2e

frontend-dev:
	cd frontend && npm run dev

backend-dev:
	cd backend && uvicorn app.main:app --reload --port 8001

clean:
	docker compose down -v
