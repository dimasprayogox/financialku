package service

import (
	"crypto/rand"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"math/big"
	"strings"
	"time"

	"github.com/google/uuid"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"financialku/internal/model"
)

var (
	ErrInvalidOTP    = errors.New("kode OTP tidak valid atau kedaluwarsa")
	ErrOTPTooMany    = errors.New("terlalu banyak percobaan, minta kode baru")
	ErrOTPThrottled  = errors.New("tunggu sebelum meminta kode baru")
	ErrOTPRequired   = errors.New("verifikasi OTP diperlukan")
	ErrOTPSendFailed = errors.New("gagal mengirim kode OTP ke email")
)

// ponytail: no Redis; OTP request throttle uses last row created_at in DB
type OTPSender interface {
	SendOTP(to, purpose, code string) error
}

type pendingRegister struct {
	Name         string `json:"name"`
	PasswordHash string `json:"password_hash"`
}

func otpCode() (string, error) {
	n, err := rand.Int(rand.Reader, big.NewInt(1000000))
	if err != nil {
		return "", err
	}
	return fmt.Sprintf("%06d", n.Int64()), nil
}

func (s *AuthService) sendOTP(email, purpose string, payload any) error {
	var last model.OTPCode
	err := s.db.Where("email = ? AND purpose = ?", email, purpose).Order("created_at DESC").First(&last).Error
	if err == nil && time.Since(last.CreatedAt) < 60*time.Second {
		return ErrOTPThrottled
	}
	if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
		return err
	}

	code, err := otpCode()
	if err != nil {
		return err
	}

	var payloadJSON *string
	if payload != nil {
		b, err := json.Marshal(payload)
		if err != nil {
			return err
		}
		s := string(b)
		payloadJSON = &s
	}

	otp := model.OTPCode{
		ID:        uuid.New(),
		Email:     email,
		Purpose:   purpose,
		CodeHash:  hashToken(code),
		Payload:   payloadJSON,
		ExpiresAt: time.Now().Add(s.cfg.OTPTTL),
	}

	err = s.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Model(&model.OTPCode{}).
			Where("email = ? AND purpose = ? AND used_at IS NULL", email, purpose).
			Update("used_at", time.Now()).Error; err != nil {
			return err
		}
		return tx.Create(&otp).Error
	})
	if err != nil {
		return err
	}

	if s.mailer == nil {
		return nil
	}
	if err := s.mailer.SendOTP(email, purpose, code); err != nil {
		slog.Error("send OTP email failed", "email", email, "purpose", purpose, "error", err)
		return ErrOTPSendFailed
	}
	return nil
}

func (s *AuthService) RequestRegisterOTP(in RegisterInput) error {
	name := strings.TrimSpace(in.Name)
	email := strings.ToLower(strings.TrimSpace(in.Email))
	if name == "" {
		return ErrInvalidName
	}
	if !validEmail(email) {
		return ErrInvalidEmail
	}
	if len(in.Password) < 8 {
		return ErrWeakPassword
	}

	var count int64
	if err := s.db.Model(&model.User{}).Where("email = ?", email).Count(&count).Error; err != nil {
		return err
	}
	if count > 0 {
		return ErrEmailRegistered
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(in.Password), bcrypt.DefaultCost)
	if err != nil {
		return err
	}

	return s.sendOTP(email, "register", pendingRegister{Name: name, PasswordHash: string(hash)})
}

func (s *AuthService) VerifyRegisterOTP(email, code string) (model.AuthUser, error) {
	email = strings.ToLower(strings.TrimSpace(email))

	var user model.User
	var otpResult error
	err := s.db.Transaction(func(tx *gorm.DB) error {
		otp, err := lockValidOTP(tx, email, "register", s.cfg.OTPMaxTries)
		if err != nil {
			return err
		}
		if !otpMatches(otp, code) {
			if err := tx.Model(&otp).Update("attempts", otp.Attempts+1).Error; err != nil {
				return err
			}
			otpResult = ErrInvalidOTP
			return nil
		}

		var pending pendingRegister
		if otp.Payload == nil || json.Unmarshal([]byte(*otp.Payload), &pending) != nil {
			return ErrInvalidOTP
		}

		user = model.User{
			ID:       uuid.New(),
			Name:     pending.Name,
			Email:    email,
			Password: pending.PasswordHash,
		}
		if err := tx.Create(&user).Error; err != nil {
			if isUniqueViolation(err) {
				return ErrEmailRegistered
			}
			return err
		}
		return tx.Model(&otp).Update("used_at", time.Now()).Error
	})
	if err != nil {
		return model.AuthUser{}, err
	}
	if otpResult != nil {
		return model.AuthUser{}, otpResult
	}
	return model.AuthUser{ID: user.ID, Name: user.Name, Email: user.Email}, nil
}

func (s *AuthService) RequestLoginOTP(in LoginInput) error {
	email := strings.ToLower(strings.TrimSpace(in.Email))

	var user model.User
	if err := s.db.Where("email = ?", email).First(&user).Error; err != nil {
		return ErrInvalidCredentials
	}
	if bcrypt.CompareHashAndPassword([]byte(user.Password), []byte(in.Password)) != nil {
		return ErrInvalidCredentials
	}

	return s.sendOTP(email, "login", nil)
}

func (s *AuthService) VerifyLoginOTP(email, code string) (string, string, model.AuthUser, error) {
	email = strings.ToLower(strings.TrimSpace(email))

	var user model.User
	var otpResult error
	err := s.db.Transaction(func(tx *gorm.DB) error {
		otp, err := lockValidOTP(tx, email, "login", s.cfg.OTPMaxTries)
		if err != nil {
			return err
		}
		if !otpMatches(otp, code) {
			if err := tx.Model(&otp).Update("attempts", otp.Attempts+1).Error; err != nil {
				return err
			}
			otpResult = ErrInvalidOTP
			return nil
		}
		if err := tx.Model(&otp).Update("used_at", time.Now()).Error; err != nil {
			return err
		}
		return tx.Where("email = ?", email).First(&user).Error
	})
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return "", "", model.AuthUser{}, ErrInvalidCredentials
		}
		return "", "", model.AuthUser{}, err
	}
	if otpResult != nil {
		return "", "", model.AuthUser{}, otpResult
	}

	refresh, sid, err := s.issueRefresh(user.ID)
	if err != nil {
		return "", "", model.AuthUser{}, err
	}
	token, err := s.issueToken(user, sid)
	if err != nil {
		return "", "", model.AuthUser{}, err
	}
	return token, refresh, model.AuthUser{ID: user.ID, Name: user.Name, Email: user.Email}, nil
}

// ponytail: lock is on the latest unused row; concurrent verify either waits or fails closed
func lockValidOTP(tx *gorm.DB, email, purpose string, maxTries int) (model.OTPCode, error) {
	var otp model.OTPCode
	err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
		Where("email = ? AND purpose = ? AND used_at IS NULL", email, purpose).
		Order("created_at DESC").
		First(&otp).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return otp, ErrInvalidOTP
		}
		return otp, err
	}
	if otp.ExpiresAt.Before(time.Now()) {
		return otp, ErrInvalidOTP
	}
	if otp.Attempts >= maxTries {
		return otp, ErrOTPTooMany
	}
	return otp, nil
}

func otpMatches(otp model.OTPCode, code string) bool {
	return hashToken(strings.TrimSpace(code)) == otp.CodeHash
}
