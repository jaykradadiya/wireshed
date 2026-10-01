.PHONY: up down run-server build-server tidy

up:
	docker compose up -d postgres

down:
	docker compose down

tidy:
	go mod tidy

build-server:
	go build -o bin/wireshed-server ./cmd/server

run-server:
	set -a; [ -f .env ] && . ./.env; set +a; go run ./cmd/server
