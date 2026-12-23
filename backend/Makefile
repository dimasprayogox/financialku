DB_URL ?= postgres://$(DB_USER):$(DB_PASSWORD)@localhost:5432/$(DB_NAME)?sslmode=disable
DB_USER ?= postgres
DB_PASSWORD ?= password
DB_NAME ?= financialku

migrate-up:
	go run -tags postgres github.com/golang-migrate/migrate/v4/cmd/migrate@v4.17.1 -path internal/database/migrations -database "$(DB_URL)" up

migrate-down:
	go run -tags postgres github.com/golang-migrate/migrate/v4/cmd/migrate@v4.17.1 -path internal/database/migrations -database "$(DB_URL)" down 1
