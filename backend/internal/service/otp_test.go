package service

import (
	"fmt"
	"testing"
	"time"

	"gorm.io/gorm"

	"financialku/internal/config"
	"financialku/internal/model"
)

type captureMailer struct{ lastCode string }

func (m *captureMailer) SendOTP(to, purpose, code string) error {
	m.lastCode = code
	return nil
}

func newOTPService(t *testing.T) (*AuthService, *captureMailer, *gorm.DB) {
	t.Helper()
	db := testDB(t)
	db.Exec(`CREATE TABLE IF NOT EXISTS otp_codes (id uuid primary key default gen_random_uuid(), email varchar(255) not null, purpose varchar(20) not null, code_hash varchar(255) not null, payload text null, expires_at timestamp not null, attempts int not null default 0, used_at timestamp null, created_at timestamp not null default now())`)
	m := &captureMailer{}
	s := NewAuthService(db, config.Config{
		JWTSecret: "x", JWTExpiry: time.Minute, RefreshTTL: time.Hour,
		OTPTTL: 10 * time.Minute, OTPMaxTries: 5,
	}, m)
	return s, m, db
}

func TestRegisterOTPFlow(t *testing.T) {
	s, m, db := newOTPService(t)
	email := fmt.Sprintf("otp-%d@example.com", time.Now().UnixNano())

	if err := s.RequestRegisterOTP(RegisterInput{Name: "U", Email: email, Password: "password123"}); err != nil {
		t.Fatal(err)
	}
	var cnt int64
	db.Model(&model.User{}).Where("email = ?", email).Count(&cnt)
	if cnt != 0 {
		t.Fatal("user belum boleh dibuat sebelum OTP terverifikasi")
	}

	if _, err := s.VerifyRegisterOTP(email, "000000"); err == nil && m.lastCode != "000000" {
		t.Fatal("kode salah harus ditolak")
	}

	user, err := s.VerifyRegisterOTP(email, m.lastCode)
	if err != nil {
		t.Fatalf("verify gagal: %v", err)
	}
	if user.Email != email {
		t.Fatal("user salah")
	}

	if _, err := s.VerifyRegisterOTP(email, m.lastCode); err == nil {
		t.Fatal("OTP bekas harus ditolak")
	}
}

func TestLoginOTPFlow(t *testing.T) {
	s, m, _ := newOTPService(t)
	email := fmt.Sprintf("otplogin-%d@example.com", time.Now().UnixNano())
	if err := s.RequestRegisterOTP(RegisterInput{Name: "U", Email: email, Password: "password123"}); err != nil {
		t.Fatal(err)
	}
	if _, err := s.VerifyRegisterOTP(email, m.lastCode); err != nil {
		t.Fatal(err)
	}

	if err := s.RequestLoginOTP(LoginInput{Email: email, Password: "wrongpass"}); err == nil {
		t.Fatal("password salah harus ditolak")
	}
	if err := s.RequestLoginOTP(LoginInput{Email: email, Password: "password123"}); err != nil {
		t.Fatal(err)
	}
	code := m.lastCode

	// belum verify -> tidak ada token yang diterbitkan
	tok, ref, _, err := s.VerifyLoginOTP(email, code)
	if err != nil {
		t.Fatalf("verify login gagal: %v", err)
	}
	if tok == "" || ref == "" {
		t.Fatal("token harus terbit setelah OTP login terverifikasi")
	}
	if _, _, _, err := s.VerifyLoginOTP(email, code); err == nil {
		t.Fatal("OTP bekas harus ditolak")
	}
}

func TestOTPMaxAttempts(t *testing.T) {
	s, m, _ := newOTPService(t)
	email := fmt.Sprintf("otptries-%d@example.com", time.Now().UnixNano())
	if err := s.RequestRegisterOTP(RegisterInput{Name: "U", Email: email, Password: "password123"}); err != nil {
		t.Fatal(err)
	}
	wrong := "999999"
	if m.lastCode == wrong {
		wrong = "888888"
	}
	for i := 0; i < 5; i++ {
		if _, err := s.VerifyRegisterOTP(email, wrong); err != ErrInvalidOTP {
			t.Fatalf("percobaan %d: harus ErrInvalidOTP, dapat %v", i, err)
		}
	}
	if _, err := s.VerifyRegisterOTP(email, m.lastCode); err != ErrOTPTooMany {
		t.Fatalf("harus ErrOTPTooMany, dapat %v", err)
	}
}
