package config

import (
	"log"
	"os"
	"time"

	"github.com/joho/godotenv"
)

type Config struct {
	AppName string
	AppEnv  string
	Port    string

	DBHost     string
	DBPort     string
	DBUser     string
	DBPassword string
	DBName     string
	DBSSLMode  string

	JWTSecret  string
	JWTExpiry  time.Duration
	ResetURL   string
	ResetTTL   time.Duration
	ResetToken int

	RefreshTTL time.Duration

	SMTPHost     string
	SMTPPort     string
	SMTPUsername string
	SMTPPassword string
	SMTPFrom     string
	OTPTTL       time.Duration
	OTPMaxTries  int
	OTPDomain    string
}

func Load() Config {
	_ = godotenv.Load()

	cfg := Config{
		AppName:    env("APP_NAME", "Financialku"),
		AppEnv:     env("APP_ENV", "development"),
		Port:       env("APP_PORT", "8080"),
		DBHost:     env("DB_HOST", "localhost"),
		DBPort:     env("DB_PORT", "5432"),
		DBUser:     env("DB_USER", "postgres"),
		DBPassword: os.Getenv("DB_PASSWORD"),
		DBName:     env("DB_NAME", "financialku"),
		DBSSLMode:  env("DB_SSLMODE", "disable"),
		JWTSecret:  os.Getenv("JWT_SECRET"),
		JWTExpiry:  15 * time.Minute,
		ResetURL:   env("FRONTEND_RESET_URL", "http://localhost:5173/reset-password"),
		ResetTTL:   time.Hour,
		ResetToken: 32,
		RefreshTTL: 30 * 24 * time.Hour,

		SMTPHost:     os.Getenv("SMTP_HOST"),
		SMTPPort:     env("SMTP_PORT", "587"),
		SMTPUsername: os.Getenv("SMTP_USERNAME"),
		SMTPPassword: os.Getenv("SMTP_PASSWORD"),
		SMTPFrom:     os.Getenv("SMTP_FROM"),
		OTPTTL:       10 * time.Minute,
		OTPMaxTries:  5,
		OTPDomain:    env("OTP_DOMAIN", "financialku.dimaaspryg.my.id"),
	}

	if cfg.JWTSecret == "" {
		log.Fatal("JWT_SECRET wajib diset")
	}

	return cfg
}

func env(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}
