package router

import (
	"encoding/json"
	"strings"
	"time"

	"github.com/gofiber/fiber/v3"
	"github.com/gofiber/fiber/v3/middleware/limiter"

	"financialku/internal/handler"
	"financialku/internal/middleware"
	"financialku/internal/service"
	"financialku/pkg/response"
)

func Register(app *fiber.App, authSvc *service.AuthService, authHandler *handler.AuthHandler, incomeHandler *handler.IncomeHandler, expenseHandler *handler.ExpenseHandler, dashboardHandler *handler.DashboardHandler) {
	api := app.Group("/api/v1")

	authLimiter := limiter.New(limiter.Config{
		Max:        10,
		Expiration: time.Minute,
	})

	// ponytail: in-memory limiter, resets on restart and is per-instance; move to Redis Storage when scaled
	otpEmailLimiter := limiter.New(limiter.Config{
		Max:        3,
		Expiration: 10 * time.Minute,
		KeyGenerator: func(c fiber.Ctx) string {
			var body struct {
				Email string `json:"email"`
			}
			_ = json.Unmarshal(c.Body(), &body)
			return c.IP() + "|" + strings.ToLower(strings.TrimSpace(body.Email))
		},
		LimitReached: func(c fiber.Ctx) error {
			return response.Error(c, fiber.StatusTooManyRequests, "terlalu banyak permintaan kode OTP")
		},
	})

	auth := api.Group("/auth")

	auth.Post("/register/request-otp", authLimiter, otpEmailLimiter, authHandler.RequestRegisterOTP)
	auth.Post("/register/verify-otp", authLimiter, authHandler.VerifyRegisterOTP)
	auth.Post("/login/request-otp", authLimiter, otpEmailLimiter, authHandler.RequestLoginOTP)
	auth.Post("/login/verify-otp", authLimiter, authHandler.VerifyLoginOTP)
	auth.Post("/refresh", authHandler.Refresh, authLimiter)
	auth.Post("/forgot-password", authHandler.ForgotPassword, authLimiter)
	auth.Post("/reset-password", authHandler.ResetPassword, authLimiter)

	auth.Post("/logout", middleware.Auth(authSvc), authHandler.Logout)
	auth.Get("/me", middleware.Auth(authSvc), authHandler.Me)
	auth.Put("/me", middleware.Auth(authSvc), authHandler.UpdateProfile)

	incomes := api.Group("/incomes", middleware.Auth(authSvc))
	incomes.Get("/", incomeHandler.List)
	incomes.Get("/:id", incomeHandler.Get)
	incomes.Post("/", incomeHandler.Create)
	incomes.Put("/:id", incomeHandler.Update)
	incomes.Delete("/:id", incomeHandler.Delete)

	expenses := api.Group("/expenses", middleware.Auth(authSvc))
	expenses.Get("/", expenseHandler.List)
	expenses.Get("/:id", expenseHandler.Get)
	expenses.Post("/", expenseHandler.Create)
	expenses.Put("/:id", expenseHandler.Update)
	expenses.Delete("/:id", expenseHandler.Delete)

	dashboard := api.Group("/dashboard", middleware.Auth(authSvc))
	dashboard.Get("/summary", dashboardHandler.Summary)
	dashboard.Get("/chart", dashboardHandler.Chart)
	dashboard.Get("/categories", dashboardHandler.Categories)
	dashboard.Get("/recent-transactions", dashboardHandler.RecentTransactions)
	dashboard.Get("/sources", dashboardHandler.Sources)
	dashboard.Get("/expense-categories", dashboardHandler.ExpenseCategories)
}
