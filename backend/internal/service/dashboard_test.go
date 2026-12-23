package service

import (
	"testing"

	"github.com/google/uuid"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"

	"financialku/internal/model"
)

func TestDashboardSummaryAndChart(t *testing.T) {
	db, err := gorm.Open(postgres.Open("host=localhost port=5432 user=postgres password=password dbname=financialku sslmode=disable"), &gorm.Config{})
	if err != nil {
		t.Skipf("db tidak tersedia: %v", err)
	}
	if err := db.Exec("SELECT 1 FROM users LIMIT 1").Error; err != nil {
		t.Skip("db belum dimigrasi")
	}
	s := NewDashboardService(db)
	owner, other := uuid.New(), uuid.New()
	for _, u := range []uuid.UUID{owner, other} {
		db.Exec("INSERT INTO users (id, name, email, password) VALUES (?, 'T', ?, 'x')", u, u.String()+"@test.local")
	}
	defer db.Where("id IN ?", []uuid.UUID{owner, other}).Delete(&model.User{})
	defer db.Delete(&model.Income{}, "user_id IN ?", []uuid.UUID{owner, other})
	defer db.Delete(&model.Expense{}, "user_id IN ?", []uuid.UUID{owner, other})

	is := NewIncomeService(db)
	es := NewExpenseService(db)
	for _, in := range []IncomeInput{
		{Amount: 1000, Source: "Gaji", TransactionDate: "2026-01-15"},
		{Amount: 500, Source: "Bonus", TransactionDate: "2026-12-05"},
	} {
		if _, err := is.Create(owner, in); err != nil {
			t.Fatal(err)
		}
	}
	if _, err := es.Create(owner, ExpenseInput{Amount: 200, Category: "Makanan", TransactionDate: "2026-12-10"}); err != nil {
		t.Fatal(err)
	}
	if _, err := es.Create(other, ExpenseInput{Amount: 9999, Category: "Makanan", TransactionDate: "2026-12-10"}); err != nil {
		t.Fatal(err)
	}

	sum, err := s.Summary(owner, "all", "calendar", "", "")
	if err != nil {
		t.Fatal(err)
	}
	if sum.TotalIncome != 1500 || sum.TotalExpense != 200 || sum.TotalBalance != 1300 {
		t.Fatalf("unexpected summary: %+v", sum)
	}

	chart, err := s.YearlyChart(owner, 2026)
	if err != nil {
		t.Fatal(err)
	}
	if len(chart) != 12 || chart[0].Income != 1000 || chart[11].Income != 500 || chart[11].Expense != 200 {
		t.Fatalf("unexpected chart: %+v", chart)
	}
	if chart[0].Month != "2026-01" || chart[11].Month != "2026-12" {
		t.Fatalf("unexpected labels: %s %s", chart[0].Month, chart[11].Month)
	}

	expCats, incCats, err := s.CategoryBreakdown(owner, "custom", "calendar", "2026-12-01", "2026-12-31")
	if err != nil {
		t.Fatal(err)
	}
	if len(expCats) != 1 || expCats[0].Label != "Makanan" || expCats[0].Total != 200 || expCats[0].Percentage != 100 {
		t.Fatalf("unexpected expense breakdown: %+v", expCats)
	}
	if len(incCats) != 1 || incCats[0].Label != "Bonus" || incCats[0].Total != 500 {
		t.Fatalf("unexpected income breakdown: %+v", incCats)
	}

	recent, err := s.RecentTransactions(owner, 10)
	if err != nil {
		t.Fatal(err)
	}
	if len(recent) != 3 || recent[0].Type != "expense" || recent[2].Type != "income" || recent[2].Label != "Gaji" {
		t.Fatalf("unexpected recent: %+v", recent)
	}

	pay, err := s.Summary(owner, "month", "payday", "", "")
	if err != nil {
		t.Fatal(err)
	}
	if pay.StartDate == "" || pay.EndDate == "" || pay.StartDate >= pay.EndDate {
		t.Fatalf("unexpected payday range: %+v", pay)
	}
	if _, err := s.Summary(owner, "bogus", "calendar", "", ""); err != ErrInvalidPeriod {
		t.Fatalf("want ErrInvalidPeriod, got %v", err)
	}
}
