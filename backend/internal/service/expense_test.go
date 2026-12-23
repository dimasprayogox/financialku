package service

import (
	"testing"

	"github.com/google/uuid"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"

	"financialku/internal/model"
)

func TestExpenseValidation(t *testing.T) {
	s := NewExpenseService(nil)
	uid := uuid.New()
	cases := []struct {
		name string
		in   ExpenseInput
		want error
	}{
		{"amount nol", ExpenseInput{Amount: 0, Category: "Makanan", TransactionDate: "2026-12-20"}, ErrInvalidAmount},
		{"amount negatif", ExpenseInput{Amount: -1, Category: "Makanan", TransactionDate: "2026-12-20"}, ErrInvalidAmount},
		{"category asing", ExpenseInput{Amount: 100, Category: "Judol", TransactionDate: "2026-12-20"}, ErrInvalidCategory},
		{"tanggal kosong", ExpenseInput{Amount: 100, Category: "Makanan"}, ErrInvalidTransactionAt},
		{"tanggal salah format", ExpenseInput{Amount: 100, Category: "Makanan", TransactionDate: "20-12-2026"}, ErrInvalidTransactionAt},
	}
	for _, tc := range cases {
		if _, err := s.Create(uid, tc.in); err != tc.want {
			t.Errorf("%s: got %v, want %v", tc.name, err, tc.want)
		}
	}
}

func TestExpenseCRUD(t *testing.T) {
	db, err := gorm.Open(postgres.Open("host=localhost port=5432 user=postgres password=password dbname=financialku sslmode=disable"), &gorm.Config{})
	if err != nil {
		t.Skipf("db tidak tersedia: %v", err)
	}
	if err := db.Exec("SELECT 1 FROM users LIMIT 1").Error; err != nil {
		t.Skip("db belum dimigrasi")
	}
	s := NewExpenseService(db)
	owner, other := uuid.New(), uuid.New()
	for _, u := range []uuid.UUID{owner, other} {
		db.Exec("INSERT INTO users (id, name, email, password) VALUES (?, 'T', ?, 'x')", u, u.String()+"@test.local")
	}
	defer db.Where("id IN ?", []uuid.UUID{owner, other}).Delete(&model.User{})

	inc, err := s.Create(owner, ExpenseInput{Amount: 5000000, Category: "Makanan", TransactionDate: "2026-12-20", Description: "Makanan"})
	if err != nil {
		t.Fatal(err)
	}
	defer db.Delete(&model.Expense{}, "user_id IN ?", []uuid.UUID{owner, other})

	if _, err := s.Get(other, inc.ID); err != ErrExpenseNotFound {
		t.Fatalf("user lain harus ditolak, got %v", err)
	}
	if _, err := s.Update(other, inc.ID, ExpenseInput{Amount: 1, Category: "Makanan", TransactionDate: "2026-12-20"}); err != ErrExpenseNotFound {
		t.Fatalf("update lintas user harus ditolak, got %v", err)
	}
	if err := s.Delete(other, inc.ID); err != ErrExpenseNotFound {
		t.Fatalf("delete lintas user harus ditolak, got %v", err)
	}
	upd, err := s.Update(owner, inc.ID, ExpenseInput{Amount: 7000000, Category: "BBM", TransactionDate: "2026-12-21"})
	if err != nil || upd.Amount != 7000000 || upd.Category != "BBM" {
		t.Fatalf("update gagal: %v %+v", err, upd)
	}
	res, err := s.List(owner, ExpenseFilter{Search: "nomatch"})
	if err != nil || res.Total != 0 {
		t.Fatalf("search gagal: %v %+v", err, res)
	}
	if _, err := s.List(owner, ExpenseFilter{StartDate: "2026-12-22", EndDate: "2026-12-21"}); err != ErrInvalidDateRange {
		t.Fatalf("range terbalik harus error, got %v", err)
	}
	if err := s.Delete(owner, inc.ID); err != nil {
		t.Fatal(err)
	}
}
