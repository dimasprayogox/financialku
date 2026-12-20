package config

import (
	"log"
	"os"
)

type Config struct {
	Port string
}

func Load() Config {
	if port := os.Getenv("APP_PORT"); port != "" {
		return Config{Port: port}
	}
	log.Println("APP_PORT tidak diset, menggunakan 8080")
	return Config{Port: "8080"}
}
