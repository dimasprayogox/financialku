package service

import (
	"testing"

	"github.com/google/uuid"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"

	"financialku/internal/model"
)

func TestIncomeValidation(t *testing.T) {
	s := NewIncomeService(nil)
	uid := uuid.New()
	cases := []struct {
		name string
		in   IncomeInput
		want error
	}{
		{"amount nol", IncomeInput{Amount: 0, Source: "Gaji", TransactionDate: "2026-12-20"}, ErrInvalidAmount},
		{"amount negatif", IncomeInput{Amount: -1, Source: "Gaji", TransactionDate: "2026-12-20"}, ErrInvalidAmount},
		{"source asing", IncomeInput{Amount: 100, Source: "Judol", TransactionDate: "2026-12-20"}, ErrInvalidSource},
		{"tanggal kosong", IncomeInput{Amount: 100, Source: "Gaji"}, ErrInvalidTransactionAt},
		{"tanggal salah format", IncomeInput{Amount: 100, Source: "Gaji", TransactionDate: "20-12-2026"}, ErrInvalidTransactionAt},
	}
	for _, tc := range cases {
		if _, err := s.Create(uid, tc.in); err != tc.want {
			t.Errorf("%s: got %v, want %v", tc.name, err, tc.want)
		}
	}
}

func TestIncomeCRUD(t *testing.T) {
	db, err := gorm.Open(postgres.Open("host=localhost port=5432 user=postgres password=password dbname=financialku sslmode=disable"), &gorm.Config{})
	if err != nil {
		t.Skipf("db tidak tersedia: %v", err)
	}
	if err := db.Exec("SELECT 1 FROM users LIMIT 1").Error; err != nil {
		t.Skip("db belum dimigrasi")
	}
	s := NewIncomeService(db)
	owner, other := uuid.New(), uuid.New()
	for _, u := range []uuid.UUID{owner, other} {
		db.Exec("INSERT INTO users (id, name, email, password) VALUES (?, 'T', ?, 'x')", u, u.String()+"@test.local")
	}
	defer db.Where("id IN ?", []uuid.UUID{owner, other}).Delete(&model.User{})

	inc, err := s.Create(owner, IncomeInput{Amount: 5000000, Source: "Gaji", TransactionDate: "2026-12-20", Description: "Gaji"})
	if err != nil {
		t.Fatal(err)
	}
	defer db.Delete(&model.Income{}, "user_id IN ?", []uuid.UUID{owner, other})

	if _, err := s.Get(other, inc.ID); err != ErrIncomeNotFound {
		t.Fatalf("user lain harus ditolak, got %v", err)
	}
	if _, err := s.Update(other, inc.ID, IncomeInput{Amount: 1, Source: "Gaji", TransactionDate: "2026-12-20"}); err != ErrIncomeNotFound {
		t.Fatalf("update lintas user harus ditolak, got %v", err)
	}
	if err := s.Delete(other, inc.ID); err != ErrIncomeNotFound {
		t.Fatalf("delete lintas user harus ditolak, got %v", err)
	}
	upd, err := s.Update(owner, inc.ID, IncomeInput{Amount: 7000000, Source: "Bonus", TransactionDate: "2026-12-21"})
	if err != nil || upd.Amount != 7000000 || upd.Source != "Bonus" {
		t.Fatalf("update gagal: %v %+v", err, upd)
	}
	res, err := s.List(owner, IncomeFilter{Search: "nomatch"})
	if err != nil || res.Total != 0 {
		t.Fatalf("search gagal: %v %+v", err, res)
	}
	if _, err := s.List(owner, IncomeFilter{StartDate: "2026-12-22", EndDate: "2026-12-21"}); err != ErrInvalidDateRange {
		t.Fatalf("range terbalik harus error, got %v", err)
	}
	if err := s.Delete(owner, inc.ID); err != nil {
		t.Fatal(err)
	}
}
