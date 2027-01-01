package main

import (
	"log/slog"
	"os"

	"github.com/gofiber/fiber/v3"
	"github.com/gofiber/fiber/v3/middleware/cors"
	"github.com/gofiber/fiber/v3/middleware/logger"
	"github.com/gofiber/fiber/v3/middleware/recover"

	"financialku/internal/config"
	"financialku/internal/database"
	"financialku/internal/handler"
	"financialku/internal/mailer"
	"financialku/internal/router"
	"financialku/internal/service"
)

func main() {
	cfg := config.Load()

	level := slog.LevelInfo
	if cfg.AppEnv == "development" {
		level = slog.LevelDebug
	}
	log := slog.New(slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{Level: level}))
	slog.SetDefault(log)

	db, err := database.Connect(cfg)
	if err != nil {
		log.Error("database connection failed", "error", err)
		os.Exit(1)
	}

	var otpSender service.OTPSender
	if cfg.SMTPHost != "" && cfg.SMTPUsername != "" && cfg.SMTPPassword != "" {
		otpSender = mailer.New(cfg.SMTPHost, cfg.SMTPPort, cfg.SMTPUsername, cfg.SMTPPassword, cfg.SMTPFrom, cfg.OTPDomain)
	} else {
		log.Warn("SMTP belum dikonfigurasi, OTP tidak akan terkirim")
	}

	authService := service.NewAuthService(db, cfg, otpSender)
	authHandler := handler.NewAuthHandler(authService)

	incomeService := service.NewIncomeService(db)
	incomeHandler := handler.NewIncomeHandler(incomeService)

	expenseService := service.NewExpenseService(db)
	expenseHandler := handler.NewExpenseHandler(expenseService)

	dashboardService := service.NewDashboardService(db)
	dashboardHandler := handler.NewDashboardHandler(dashboardService)

	app := fiber.New(fiber.Config{
		ErrorHandler: func(c fiber.Ctx, err error) error {
			code := fiber.StatusInternalServerError
			msg := "internal server error"
			if e, ok := err.(*fiber.Error); ok {
				code = e.Code
				msg = e.Message
			}
			log.Error("request failed", "method", c.Method(), "path", c.Path(), "status", code, "error", err)
			return c.Status(code).JSON(fiber.Map{"success": false, "message": msg})
		},
	})

	app.Use(recover.New(recover.Config{
		EnableStackTrace: true,
		StackTraceHandler: func(c fiber.Ctx, e any) {
			log.Error("panic recovered", "method", c.Method(), "path", c.Path(), "panic", e)
		},
	}))
	app.Use(logger.New(logger.Config{Format: logger.JSONFormat}))
	app.Use(cors.New())

	app.Get("/health", func(c fiber.Ctx) error {
		sqlDB, err := db.DB()
		if err == nil {
			err = sqlDB.PingContext(c.Context())
		}
		if err != nil {
			log.Error("health check failed", "error", err)
			return c.Status(fiber.StatusServiceUnavailable).JSON(fiber.Map{
				"success": false,
				"message": "database unavailable",
			})
		}
		return c.JSON(fiber.Map{"success": true, "message": "ok"})
	})

	app.Get("/", func(c fiber.Ctx) error {
		return c.JSON(fiber.Map{
			"message": "Financialku API is running",
		})
	})

	router.Register(app, authService, authHandler, incomeHandler, expenseHandler, dashboardHandler)

	log.Info("server starting", "port", cfg.Port, "env", cfg.AppEnv)
	if err := app.Listen(":" + cfg.Port); err != nil {
		log.Error("server stopped", "error", err)
		os.Exit(1)
	}
}
