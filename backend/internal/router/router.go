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

func Register(app *fiber.App, authSvc *service.AuthService, authHandler *handler.AuthHandler) {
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
}
