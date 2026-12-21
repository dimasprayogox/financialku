package service

import (
	"fmt"
	"testing"
	"time"

	"github.com/google/uuid"

	"gorm.io/driver/postgres"
	"gorm.io/gorm"

	"financialku/internal/config"
)

func testDB(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(postgres.Open("host=localhost port=5432 user=postgres password=password dbname=financialku sslmode=disable"), &gorm.Config{})
	if err != nil {
		t.Skipf("db tidak tersedia: %v", err)
	}
	return db
}

func TestRefreshFlow(t *testing.T) {
	db := testDB(t)
	db.Exec("CREATE TABLE IF NOT EXISTS refresh_tokens (id uuid primary key default gen_random_uuid(), user_id uuid not null, token_hash varchar(255) not null, expires_at timestamp not null, revoked_at timestamp null, created_at timestamp not null default now())")
	s := NewAuthService(db, config.Config{JWTSecret: "x", JWTExpiry: 15, RefreshTTL: 1 << 40, OTPTTL: time.Minute, OTPMaxTries: 5}, nil)

	var uidStr string
	if err := db.Raw("SELECT id::text FROM users WHERE email = ?", "t-refresh@example.com").Scan(&uidStr).Error; err != nil {
		t.Fatal(err)
	}
	var uid uuid.UUID
	if uidStr == "" {
		u, err := s.Register(RegisterInput{Name: "T", Email: "t-refresh@example.com", Password: "password123"})
		if err != nil {
			t.Fatal(err)
		}
		uid = u.ID
	} else {
		uid = uuid.MustParse(uidStr)
	}

	_, refresh, _, err := s.Login(LoginInput{Email: "t-refresh@example.com", Password: "password123"})
	if err != nil {
		t.Fatal(err)
	}

	access, refresh2, err := s.Refresh(refresh)
	if err != nil {
		t.Fatalf("refresh gagal: %v", err)
	}
	if access == "" || refresh2 == "" || refresh2 == refresh {
		t.Fatal("token tidak dirotasi")
	}

	if _, _, err := s.Refresh(refresh); err == nil {
		t.Fatal("token lama harus ditolak")
	}
	_, _, err = s.Refresh(refresh2)
	if err != nil {
		t.Fatalf("refresh2 gagal: %v", err)
	}
	_, refresh3, _, err := s.Login(LoginInput{Email: "t-refresh@example.com", Password: "password123"})
	if err != nil {
		t.Fatal(err)
	}
	if err := s.Logout(uid, refresh3); err != nil {
		t.Fatal(err)
	}
	if _, _, err := s.Refresh(refresh3); err == nil {
		t.Fatal("token setelah logout harus ditolak")
	}

}

func TestLogoutOneSession(t *testing.T) {
	db := testDB(t)
	s := NewAuthService(db, config.Config{JWTSecret: "x", JWTExpiry: time.Minute, RefreshTTL: time.Hour, OTPTTL: time.Minute, OTPMaxTries: 5}, nil)
	email := fmt.Sprintf("sess-%d@example.com", time.Now().UnixNano())
	if _, err := s.Register(RegisterInput{Name: "T", Email: email, Password: "password123"}); err != nil {
		t.Fatal(err)
	}

	tok1, ref1, _, err := s.Login(LoginInput{Email: email, Password: "password123"})
	if err != nil {
		t.Fatal(err)
	}
	tok2, ref2, _, err := s.Login(LoginInput{Email: email, Password: "password123"})
	if err != nil {
		t.Fatal(err)
	}

	uid1, sid1, err := s.ParseToken(tok1)
	if err != nil {
		t.Fatal(err)
	}
	if !s.SessionActive(uid1, sid1) {
		t.Fatal("sesi 1 harus aktif")
	}
	uid2, sid2, err := s.ParseToken(tok2)
	if err != nil {
		t.Fatal(err)
	}

	if err := s.Logout(uid1, ref1); err != nil {
		t.Fatal(err)
	}
	if s.SessionActive(uid1, sid1) {
		t.Fatal("sesi 1 harus mati setelah logout")
	}
	if !s.SessionActive(uid2, sid2) {
		t.Fatal("sesi 2 tidak boleh terpengaruh logout sesi 1")
	}
	if _, _, err := s.Refresh(ref1); err == nil {
		t.Fatal("refresh token sesi 1 harus ditolak")
	}
	_ = ref2
}
