.PHONY: up down run-server build-server tidy test test-go test-web pack-extension

pack-extension:
	cd extension && zip -FS -r ../web/public/wireshed-interceptor.zip . -x "*.DS_Store"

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

test: test-go test-web

test-go:
	set -a; [ -f .env ] && . ./.env; set +a; \
	TEST_DATABASE_URL="$${TEST_DATABASE_URL:-$${DATABASE_URL}}" go test -p 1 ./tests/...
	go build ./...
test-web:
	cd web && npm test
