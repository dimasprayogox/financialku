package handler

import (
	"errors"

	"github.com/gofiber/fiber/v3"
	"github.com/google/uuid"

	"financialku/internal/service"
	"financialku/pkg/response"
)

type AuthHandler struct {
	svc *service.AuthService
}

func NewAuthHandler(svc *service.AuthService) *AuthHandler {
	return &AuthHandler{svc: svc}
}

type registerRequest struct {
	Name            string `json:"name"`
	Email           string `json:"email"`
	Password        string `json:"password"`
	ConfirmPassword string `json:"confirm_password"`
}

func (h *AuthHandler) RequestRegisterOTP(c fiber.Ctx) error {
	var req registerRequest
	if err := c.Bind().Body(&req); err != nil {
		return response.Error(c, fiber.StatusBadRequest, "payload tidak valid")
	}

	if req.Password != req.ConfirmPassword {
		return response.ValidationError(c, "Validation failed", map[string]string{"confirm_password": "konfirmasi password tidak sama"})
	}

	err := h.svc.RequestRegisterOTP(service.RegisterInput{
		Name: req.Name, Email: req.Email, Password: req.Password,
	})
	if err != nil {
		switch {
		case errors.Is(err, service.ErrEmailRegistered):
			return response.Error(c, fiber.StatusConflict, err.Error())
		case errors.Is(err, service.ErrOTPThrottled):
			return response.Error(c, fiber.StatusTooManyRequests, err.Error())
		case errors.Is(err, service.ErrInvalidName):
			return response.ValidationError(c, "Validation failed", map[string]string{"name": err.Error()})
		case errors.Is(err, service.ErrInvalidEmail):
			return response.ValidationError(c, "Validation failed", map[string]string{"email": err.Error()})
		case errors.Is(err, service.ErrWeakPassword):
			return response.ValidationError(c, "Validation failed", map[string]string{"password": err.Error()})
		case errors.Is(err, service.ErrOTPSendFailed):
			return response.Error(c, fiber.StatusBadGateway, err.Error())
		default:
			return response.Error(c, fiber.StatusInternalServerError, "gagal mengirim kode OTP")
		}
	}

	return response.Success(c, fiber.StatusOK, "Kode OTP telah dikirim ke email", nil)
}

func (h *AuthHandler) VerifyRegisterOTP(c fiber.Ctx) error {
	var req otpRequest
	if err := c.Bind().Body(&req); err != nil {
		return response.Error(c, fiber.StatusBadRequest, "payload tidak valid")
	}

	user, err := h.svc.VerifyRegisterOTP(req.Email, req.Code)
	if err != nil {
		switch {
		case errors.Is(err, service.ErrEmailRegistered):
			return response.Error(c, fiber.StatusConflict, err.Error())
		case errors.Is(err, service.ErrOTPTooMany):
			return response.Error(c, fiber.StatusTooManyRequests, err.Error())
		case errors.Is(err, service.ErrInvalidOTP):
			return response.Error(c, fiber.StatusUnprocessableEntity, err.Error())
		default:
			return response.Error(c, fiber.StatusInternalServerError, "gagal verifikasi OTP")
		}
	}

	return response.Success(c, fiber.StatusCreated, "User registered successfully", user)
}

type otpRequest struct {
	Email string `json:"email"`
	Code  string `json:"code"`
}

func (h *AuthHandler) RequestLoginOTP(c fiber.Ctx) error {
	var req loginRequest
	if err := c.Bind().Body(&req); err != nil {
		return response.Error(c, fiber.StatusBadRequest, "payload tidak valid")
	}

	err := h.svc.RequestLoginOTP(service.LoginInput{Email: req.Email, Password: req.Password})
	if err != nil {
		switch {
		case errors.Is(err, service.ErrInvalidCredentials):
			return response.Error(c, fiber.StatusUnauthorized, err.Error())
		case errors.Is(err, service.ErrOTPThrottled):
			return response.Error(c, fiber.StatusTooManyRequests, err.Error())
		case errors.Is(err, service.ErrOTPSendFailed):
			return response.Error(c, fiber.StatusBadGateway, err.Error())
		default:
			return response.Error(c, fiber.StatusInternalServerError, "gagal mengirim kode OTP")
		}
	}

	return response.Success(c, fiber.StatusOK, "Kode OTP telah dikirim ke email", nil)
}

func (h *AuthHandler) VerifyLoginOTP(c fiber.Ctx) error {
	var req otpRequest
	if err := c.Bind().Body(&req); err != nil {
		return response.Error(c, fiber.StatusBadRequest, "payload tidak valid")
	}

	token, refresh, user, err := h.svc.VerifyLoginOTP(req.Email, req.Code)
	if err != nil {
		switch {
		case errors.Is(err, service.ErrOTPTooMany):
			return response.Error(c, fiber.StatusTooManyRequests, err.Error())
		case errors.Is(err, service.ErrInvalidOTP), errors.Is(err, service.ErrInvalidCredentials):
			return response.Error(c, fiber.StatusUnprocessableEntity, err.Error())
		default:
			return response.Error(c, fiber.StatusInternalServerError, "gagal verifikasi OTP")
		}
	}

	return response.Success(c, fiber.StatusOK, "Login successful", fiber.Map{
		"token":         token,
		"refresh_token": refresh,
		"user":          user,
	})
}

type loginRequest struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

type refreshRequest struct {
	RefreshToken string `json:"refresh_token"`
}

func (h *AuthHandler) Refresh(c fiber.Ctx) error {
	var req refreshRequest
	if err := c.Bind().Body(&req); err != nil {
		return response.Error(c, fiber.StatusBadRequest, "payload tidak valid")
	}

	token, refresh, err := h.svc.Refresh(req.RefreshToken)
	if err != nil {
		if errors.Is(err, service.ErrInvalidRefresh) {
			return response.Error(c, fiber.StatusUnauthorized, err.Error())
		}
		return response.Error(c, fiber.StatusInternalServerError, "gagal memperbarui token")
	}

	return response.Success(c, fiber.StatusOK, "Token refreshed successfully", fiber.Map{
		"token":         token,
		"refresh_token": refresh,
	})
}

type logoutRequest struct {
	RefreshToken string `json:"refresh_token"`
}

func (h *AuthHandler) Logout(c fiber.Ctx) error {
	var req logoutRequest
	_ = c.Bind().Body(&req)
	if req.RefreshToken == "" {
		return response.Error(c, fiber.StatusBadRequest, "refresh_token wajib diisi")
	}

	if err := h.svc.Logout(currentUserID(c), req.RefreshToken); err != nil {
		return response.Error(c, fiber.StatusInternalServerError, "gagal logout")
	}
	return response.Success(c, fiber.StatusOK, "Logout successful", nil)
}

func (h *AuthHandler) Me(c fiber.Ctx) error {
	user, err := h.svc.Me(currentUserID(c))
	if err != nil {
		return response.Error(c, fiber.StatusUnauthorized, "unauthorized")
	}
	return response.Success(c, fiber.StatusOK, "Data retrieved successfully", user)
}

type updateProfileRequest struct {
	Name  string `json:"name"`
	Email string `json:"email"`
}

func (h *AuthHandler) UpdateProfile(c fiber.Ctx) error {
	var req updateProfileRequest
	if err := c.Bind().Body(&req); err != nil {
		return response.Error(c, fiber.StatusBadRequest, "payload tidak valid")
	}

	user, err := h.svc.UpdateProfile(currentUserID(c), req.Name, req.Email)
	if err != nil {
		switch {
		case errors.Is(err, service.ErrEmailRegistered):
			return response.Error(c, fiber.StatusConflict, err.Error())
		case errors.Is(err, service.ErrInvalidName), errors.Is(err, service.ErrInvalidEmail):
			return response.ValidationError(c, "Validation failed", map[string]string{"input": err.Error()})
		default:
			return response.Error(c, fiber.StatusInternalServerError, "gagal memperbarui profil")
		}
	}

	return response.Success(c, fiber.StatusOK, "Profile updated successfully", user)
}

type forgotPasswordRequest struct {
	Email string `json:"email"`
}

func (h *AuthHandler) ForgotPassword(c fiber.Ctx) error {
	var req forgotPasswordRequest
	if err := c.Bind().Body(&req); err != nil {
		return response.Error(c, fiber.StatusBadRequest, "payload tidak valid")
	}

	err := h.svc.ForgotPassword(req.Email)
	if err != nil {
		switch {
		case errors.Is(err, service.ErrInvalidEmail):
			return response.ValidationError(c, "Validation failed", map[string]string{"email": err.Error()})
		case errors.Is(err, service.ErrOTPThrottled):
			return response.Error(c, fiber.StatusTooManyRequests, err.Error())
		case errors.Is(err, service.ErrOTPSendFailed):
			return response.Error(c, fiber.StatusBadGateway, err.Error())
		default:
			return response.Error(c, fiber.StatusInternalServerError, "gagal memproses permintaan")
		}
	}

	return response.Success(c, fiber.StatusOK, "If the email is registered, a reset code has been sent", nil)
}

type resetPasswordRequest struct {
	Email           string `json:"email"`
	Code            string `json:"code"`
	NewPassword     string `json:"new_password"`
	ConfirmPassword string `json:"confirm_password"`
}

func (h *AuthHandler) ResetPassword(c fiber.Ctx) error {
	var req resetPasswordRequest
	if err := c.Bind().Body(&req); err != nil {
		return response.Error(c, fiber.StatusBadRequest, "payload tidak valid")
	}

	if req.NewPassword != req.ConfirmPassword {
		return response.ValidationError(c, "Validation failed", map[string]string{"confirm_password": "konfirmasi password tidak sama"})
	}

	err := h.svc.ResetPassword(service.ResetPasswordInput{Email: req.Email, Code: req.Code, NewPassword: req.NewPassword})
	if err != nil {
		switch {
		case errors.Is(err, service.ErrInvalidOTP):
			return response.Error(c, fiber.StatusUnprocessableEntity, err.Error())
		case errors.Is(err, service.ErrOTPTooMany):
			return response.Error(c, fiber.StatusTooManyRequests, err.Error())
		case errors.Is(err, service.ErrWeakPassword):
			return response.ValidationError(c, "Validation failed", map[string]string{"new_password": err.Error()})
		default:
			return response.Error(c, fiber.StatusInternalServerError, "gagal mereset password")
		}
	}

	return response.Success(c, fiber.StatusOK, "Password reset successfully", nil)
}

func currentUserID(c fiber.Ctx) uuid.UUID {
	id, _ := c.Locals("user_id").(uuid.UUID)
	return id
}
