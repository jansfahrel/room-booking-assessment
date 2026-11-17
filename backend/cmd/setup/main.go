
package main

import (
	"context"
	"fmt"
	"log"
	"os"
	"time"

	"example.com/room-booking/database"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/stdlib"
)

func run() error {
	url := os.Getenv("DATABASE_URL")
	if url == "" {
		return fmt.Errorf("DATABASE_URL is required")
	}

	config, err := pgx.ParseConfig(url)
	if err != nil {
		return fmt.Errorf("failed to parse database configuration: %w", err)
	}

	// Embedded migrations contain multiple SQL statements in each version.
	config.DefaultQueryExecMode = pgx.QueryExecModeSimpleProtocol

	db := stdlib.OpenDB(*config)
	defer db.Close()

	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	if err := database.Setup(ctx, db); err != nil {
		return fmt.Errorf("database setup failed: %w", err)
	}

	log.Print("database ready")
	return nil
}

func main() {
	if err := run(); err != nil {
		log.Fatal(err)
	}
}
