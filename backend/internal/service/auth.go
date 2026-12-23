package service

import (
	"errors"
	"strings"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"

	"financialku/internal/config"
	"financialku/internal/model"
)

var (
	ErrInvalidCredentials = errors.New("invalid email or password")
	ErrEmailRegistered    = errors.New("email already registered")
	ErrInvalidRefresh     = errors.New("invalid or expired refresh token")
	ErrInvalidName        = errors.New("name is required")
	ErrInvalidEmail       = errors.New("invalid email format")
	ErrWeakPassword       = errors.New("password must be at least 8 characters")
	ErrInvalidPaydayDay   = errors.New("payday_day must be between 1 and 31")
)

// ponytail: email uniqueness only via DB constraint, add pre-check when friendly errors matter
type AuthService struct {
	db     *gorm.DB
	cfg    config.Config
	mailer OTPSender
}

func NewAuthService(db *gorm.DB, cfg config.Config, mailer OTPSender) *AuthService {
	return &AuthService{db: db, cfg: cfg, mailer: mailer}
}

type RegisterInput struct {
	Name     string
	Email    string
	Password string
}

func (s *AuthService) Register(in RegisterInput) (model.AuthUser, error) {
	name := strings.TrimSpace(in.Name)
	email := strings.ToLower(strings.TrimSpace(in.Email))
	if name == "" {
		return model.AuthUser{}, ErrInvalidName
	}
	if !validEmail(email) {
		return model.AuthUser{}, ErrInvalidEmail
	}
	if len(in.Password) < 8 {
		return model.AuthUser{}, ErrWeakPassword
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(in.Password), bcrypt.DefaultCost)
	if err != nil {
		return model.AuthUser{}, err
	}

	user := model.User{
		ID:        uuid.New(),
		Name:      name,
		Email:     email,
		Password:  string(hash),
		PaydayDay: 25,
	}

	if err := s.db.Create(&user).Error; err != nil {
		if isUniqueViolation(err) {
			return model.AuthUser{}, ErrEmailRegistered
		}
		return model.AuthUser{}, err
	}

	return authUser(user), nil
}

type LoginInput struct {
	Email    string
	Password string
}

func (s *AuthService) Login(in LoginInput) (string, string, model.AuthUser, error) {
	var user model.User
	email := strings.ToLower(strings.TrimSpace(in.Email))
	if err := s.db.Where("email = ?", email).First(&user).Error; err != nil {
		return "", "", model.AuthUser{}, ErrInvalidCredentials
	}

	if bcrypt.CompareHashAndPassword([]byte(user.Password), []byte(in.Password)) != nil {
		return "", "", model.AuthUser{}, ErrInvalidCredentials
	}

	refresh, sid, err := s.issueRefresh(user.ID)
	if err != nil {
		return "", "", model.AuthUser{}, err
	}

	token, err := s.issueToken(user, sid)
	if err != nil {
		return "", "", model.AuthUser{}, err
	}

	return token, refresh, authUser(user), nil
}

func (s *AuthService) Me(userID uuid.UUID) (model.AuthUser, error) {
	var user model.User
	if err := s.db.First(&user, "id = ?", userID).Error; err != nil {
		return model.AuthUser{}, err
	}
	return authUser(user), nil
}

func (s *AuthService) UpdateProfile(userID uuid.UUID, name, email string, paydayDay *int) (model.AuthUser, error) {
	name = strings.TrimSpace(name)
	email = strings.ToLower(strings.TrimSpace(email))
	if name == "" {
		return model.AuthUser{}, ErrInvalidName
	}
	if !validEmail(email) {
		return model.AuthUser{}, ErrInvalidEmail
	}
	if paydayDay != nil && (*paydayDay < 1 || *paydayDay > 31) {
		return model.AuthUser{}, ErrInvalidPaydayDay
	}

	var user model.User
	if err := s.db.First(&user, "id = ?", userID).Error; err != nil {
		return model.AuthUser{}, err
	}

	updates := map[string]any{"name": name, "email": email}
	if paydayDay != nil {
		updates["payday_day"] = *paydayDay
	}
	if err := s.db.Model(&user).Updates(updates).Error; err != nil {
		if isUniqueViolation(err) {
			return model.AuthUser{}, ErrEmailRegistered
		}
		return model.AuthUser{}, err
	}
	if paydayDay != nil {
		user.PaydayDay = *paydayDay
	}
	user.Name, user.Email = name, email

	return authUser(user), nil
}

func authUser(u model.User) model.AuthUser {
	return model.AuthUser{ID: u.ID, Name: u.Name, Email: u.Email, PaydayDay: u.PaydayDay}
}

func (s *AuthService) ForgotPassword(email string) error {
	email = strings.ToLower(strings.TrimSpace(email))
	if !validEmail(email) {
		return ErrInvalidEmail
	}
	var user model.User
	if err := s.db.Where("email = ?", email).First(&user).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil
		}
		return err
	}
	return s.sendOTP(email, "reset", nil)
}

type ResetPasswordInput struct {
	Email       string
	Code        string
	NewPassword string
}

func (s *AuthService) ResetPassword(in ResetPasswordInput) error {
	if len(in.NewPassword) < 8 {
		return ErrWeakPassword
	}
	email := strings.ToLower(strings.TrimSpace(in.Email))
	now := time.Now()

	var otpResult error
	err := s.db.Transaction(func(tx *gorm.DB) error {
		otp, err := lockValidOTP(tx, email, "reset", s.cfg.OTPMaxTries)
		if err != nil {
			return err
		}
		if !otpMatches(otp, in.Code) {
			if err := tx.Model(&otp).Update("attempts", otp.Attempts+1).Error; err != nil {
				return err
			}
			otpResult = ErrInvalidOTP
			return nil
		}

		var user model.User
		if err := tx.Where("email = ?", email).First(&user).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrInvalidOTP
			}
			return err
		}

		passwordHash, err := bcrypt.GenerateFromPassword([]byte(in.NewPassword), bcrypt.DefaultCost)
		if err != nil {
			return err
		}

		if err := tx.Model(&model.User{}).Where("id = ?", user.ID).Update("password", string(passwordHash)).Error; err != nil {
			return err
		}
		if err := tx.Model(&otp).Update("used_at", now).Error; err != nil {
			return err
		}
		return tx.Model(&model.RefreshToken{}).Where("user_id = ? AND revoked_at IS NULL", user.ID).Update("revoked_at", now).Error
	})
	if err != nil {
		return err
	}
	return otpResult
}

func (s *AuthService) issueToken(user model.User, sessionID uuid.UUID) (string, error) {
	claims := jwt.MapClaims{
		"sub":   user.ID.String(),
		"sid":   sessionID.String(),
		"email": user.Email,
		"iat":   time.Now().Unix(),
		"exp":   time.Now().Add(s.cfg.JWTExpiry).Unix(),
	}
	return jwt.NewWithClaims(jwt.SigningMethodHS256, claims).SignedString([]byte(s.cfg.JWTSecret))
}

func (s *AuthService) issueRefresh(userID uuid.UUID) (string, uuid.UUID, error) {
	raw := randomToken(32)
	token := model.RefreshToken{
		ID:        uuid.New(),
		UserID:    userID,
		TokenHash: hashToken(raw),
		ExpiresAt: time.Now().Add(s.cfg.RefreshTTL),
	}
	if err := s.db.Create(&token).Error; err != nil {
		return "", uuid.Nil, err
	}
	return raw, token.ID, nil
}

func (s *AuthService) Refresh(refreshToken string) (string, string, error) {
	hash := hashToken(refreshToken)
	now := time.Now()

	var token model.RefreshToken
	if err := s.db.Where("token_hash = ?", hash).First(&token).Error; err != nil {
		return "", "", ErrInvalidRefresh
	}
	if token.RevokedAt != nil || token.ExpiresAt.Before(now) {
		return "", "", ErrInvalidRefresh
	}

	// ponytail: compare-and-set revoke; no token-family reuse cleanup
	res := s.db.Model(&model.RefreshToken{}).
		Where("id = ? AND revoked_at IS NULL", token.ID).
		Update("revoked_at", now)
	if res.Error != nil {
		return "", "", res.Error
	}
	if res.RowsAffected == 0 {
		return "", "", ErrInvalidRefresh
	}

	var user model.User
	if err := s.db.First(&user, "id = ?", token.UserID).Error; err != nil {
		return "", "", ErrInvalidRefresh
	}

	refresh, sid, err := s.issueRefresh(token.UserID)
	if err != nil {
		return "", "", err
	}
	access, err := s.issueToken(user, sid)
	if err != nil {
		return "", "", err
	}
	return access, refresh, nil
}

func (s *AuthService) Logout(userID uuid.UUID, refreshToken string) error {
	return s.db.Model(&model.RefreshToken{}).
		Where("user_id = ? AND token_hash = ? AND revoked_at IS NULL", userID, hashToken(refreshToken)).
		Update("revoked_at", time.Now()).Error
}

func (s *AuthService) ParseToken(tokenStr string) (uuid.UUID, uuid.UUID, error) {
	token, err := jwt.Parse(tokenStr, func(t *jwt.Token) (any, error) {
		if _, ok := t.Method.(*jwt.SigningMethodHMAC); !ok {
			return nil, errors.New("unexpected signing method")
		}
		return []byte(s.cfg.JWTSecret), nil
	})
	if err != nil || !token.Valid {
		return uuid.Nil, uuid.Nil, errors.New("invalid token")
	}
	claims, ok := token.Claims.(jwt.MapClaims)
	if !ok {
		return uuid.Nil, uuid.Nil, errors.New("invalid token")
	}
	sub, _ := claims["sub"].(string)
	sid, _ := claims["sid"].(string)
	id, err := uuid.Parse(sub)
	if err != nil {
		return uuid.Nil, uuid.Nil, errors.New("invalid token")
	}
	sessionID, err := uuid.Parse(sid)
	if err != nil {
		return uuid.Nil, uuid.Nil, errors.New("invalid token")
	}
	return id, sessionID, nil
}

// ponytail: session check is one SELECT per request; cache when traffic matters
func (s *AuthService) SessionActive(userID, sessionID uuid.UUID) bool {
	var count int64
	err := s.db.Model(&model.RefreshToken{}).
		Where("id = ? AND user_id = ? AND revoked_at IS NULL AND expires_at > ?", sessionID, userID, time.Now()).
		Count(&count).Error
	return err == nil && count > 0
}

func validEmail(email string) bool {
	if email == "" || !strings.Contains(email, "@") {
		return false
	}
	parts := strings.Split(email, "@")
	return parts[0] != "" && strings.Contains(parts[1], ".") && !strings.HasPrefix(parts[1], ".")
}

func isUniqueViolation(err error) bool {
	return strings.Contains(err.Error(), "duplicate key value violates unique constraint") ||
		strings.Contains(err.Error(), "23505")
}
