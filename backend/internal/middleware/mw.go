package middleware

import (
	"strings"

	"github.com/gofiber/fiber/v3"
	"github.com/google/uuid"

	"financialku/internal/service"
	"financialku/pkg/response"
)

func Auth(auth *service.AuthService) fiber.Handler {
	return func(c fiber.Ctx) error {
		header := c.Get("Authorization")
		if len(header) < 7 || !strings.EqualFold(header[:7], "Bearer ") {
			return response.Error(c, fiber.StatusUnauthorized, "missing or invalid authorization header")
		}

		userID, sessionID, err := auth.ParseToken(strings.TrimSpace(header[7:]))
		if err != nil || !auth.SessionActive(userID, sessionID) {
			return response.Error(c, fiber.StatusUnauthorized, "invalid or expired token")
		}

		c.SetLocal("user_id", userID)
		return c.Next()
	}
}

func UserID(c fiber.Ctx) uuid.UUID {
	id, _ := c.Locals("user_id").(uuid.UUID)
	return id
}
