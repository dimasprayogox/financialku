package service

import (
	"errors"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"financialku/internal/model"
)

var (
	ErrInvalidPeriod = errors.New("period must be today, month, year, or custom")
	ErrInvalidCycle  = errors.New("cycle must be calendar or payday")
)

type DashboardService struct {
	db *gorm.DB
}

func NewDashboardService(db *gorm.DB) *DashboardService {
	return &DashboardService{db: db}
}

type DashboardSummary struct {
	TotalBalance float64 `json:"total_balance"`
	TotalIncome  float64 `json:"total_income"`
	TotalExpense float64 `json:"total_expense"`
	MonthIncome  float64 `json:"month_income"`
	MonthExpense float64 `json:"month_expense"`
	CurrentMonth string  `json:"current_month"`
	Period       string  `json:"period"`
	StartDate    string  `json:"start_date"`
	EndDate      string  `json:"end_date"`
	Cycle        string  `json:"cycle"`
}

type BreakdownItem struct {
	Label      string  `json:"label"`
	Total      float64 `json:"total"`
	Percentage float64 `json:"percentage"`
}

type MonthlyChartItem struct {
	Month   string  `json:"month"`
	Income  float64 `json:"income"`
	Expense float64 `json:"expense"`
}

type RecentTransaction struct {
	ID              uuid.UUID `json:"id"`
	Type            string    `json:"type"`
	Amount          float64   `json:"amount"`
	Label           string    `json:"label"`
	TransactionDate time.Time `json:"transaction_date"`
	Description     *string   `json:"description"`
}

type PeriodRange struct {
	Start time.Time
	End   time.Time
}

func (s *DashboardService) payday(userID uuid.UUID) int {
	var day int
	s.db.Model(&model.User{}).Where("id = ?", userID).Pluck("payday_day", &day)
	if day < 1 || day > 31 {
		return 25
	}
	return day
}

func (s *DashboardService) resolvePeriod(userID uuid.UUID, period, cycle, startDate, endDate string) (PeriodRange, error) {
	if period == "" {
		period = "all"
	}
	if cycle == "" {
		cycle = "calendar"
	}
	if cycle != "calendar" && cycle != "payday" {
		return PeriodRange{}, ErrInvalidCycle
	}
	now := time.Now()
	today := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, time.UTC)

	day := 1
	if cycle == "payday" {
		day = s.payday(userID)
	}
	monthStart := func(t time.Time) time.Time {
		candidate := time.Date(t.Year(), t.Month(), day, 0, 0, 0, 0, time.UTC)
		if t.Before(candidate) {
			candidate = candidate.AddDate(0, -1, 0)
		}
		return candidate
	}
	nextMonth := func(t time.Time) time.Time {
		return t.AddDate(0, 1, 0)
	}

	var start, end time.Time
	switch period {
	case "all":
		return PeriodRange{}, nil
	case "today":
		start, end = today, today.AddDate(0, 0, 1)
	case "month":
		start = monthStart(today)
		end = nextMonth(start)
	case "year":
		start = time.Date(now.Year(), 1, 1, 0, 0, 0, 0, time.UTC)
		end = start.AddDate(1, 0, 0)
	case "custom":
		if startDate == "" || endDate == "" {
			return PeriodRange{}, ErrInvalidTransactionAt
		}
		sd, err := time.Parse("2006-01-02", startDate)
		if err != nil {
			return PeriodRange{}, ErrInvalidTransactionAt
		}
		ed, err := time.Parse("2006-01-02", endDate)
		if err != nil {
			return PeriodRange{}, ErrInvalidTransactionAt
		}
		if sd.After(ed) {
			return PeriodRange{}, ErrInvalidDateRange
		}
		start, end = sd, ed.AddDate(0, 0, 1)
	default:
		return PeriodRange{}, ErrInvalidPeriod
	}
	return PeriodRange{Start: start, End: end}, nil
}

func (s *DashboardService) sum(model any, userID uuid.UUID, r PeriodRange) (float64, error) {
	q := s.db.Model(model).Where("user_id = ?", userID)
	if !r.Start.IsZero() {
		q = q.Where("transaction_date >= ?", r.Start)
	}
	if !r.End.IsZero() {
		q = q.Where("transaction_date < ?", r.End)
	}
	var total float64
	if err := q.Select("COALESCE(SUM(amount), 0)").Scan(&total).Error; err != nil {
		return 0, err
	}
	return total, nil
}

func (s *DashboardService) Summary(userID uuid.UUID, period, cycle, startDate, endDate string) (DashboardSummary, error) {
	r, err := s.resolvePeriod(userID, period, cycle, startDate, endDate)
	if err != nil {
		return DashboardSummary{}, err
	}
	totalIncome, err := s.sum(&model.Income{}, userID, PeriodRange{})
	if err != nil {
		return DashboardSummary{}, err
	}
	totalExpense, err := s.sum(&model.Expense{}, userID, PeriodRange{})
	if err != nil {
		return DashboardSummary{}, err
	}
	periodIncome, err := s.sum(&model.Income{}, userID, r)
	if err != nil {
		return DashboardSummary{}, err
	}
	periodExpense, err := s.sum(&model.Expense{}, userID, r)
	if err != nil {
		return DashboardSummary{}, err
	}

	now := time.Now()
	return DashboardSummary{
		TotalBalance: totalIncome - totalExpense,
		TotalIncome:  periodIncome,
		TotalExpense: periodExpense,
		MonthIncome:  periodIncome,
		MonthExpense: periodExpense,
		CurrentMonth: now.Format("2006-01"),
		Period:       orDefault(period, "all"),
		StartDate:    formatDate(r.Start),
		EndDate:      formatDate(r.End.AddDate(0, 0, -1)),
		Cycle:        orDefault(cycle, "calendar"),
	}, nil
}

func (s *DashboardService) YearlyChart(userID uuid.UUID, year int) ([]MonthlyChartItem, error) {
	start := time.Date(year, 1, 1, 0, 0, 0, 0, time.UTC)
	end := start.AddDate(1, 0, 0)

	type row struct {
		Month int
		Total float64
	}
	group := func(model any) (map[int]float64, error) {
		var rows []row
		if err := s.db.Model(model).
			Where("user_id = ? AND transaction_date >= ? AND transaction_date < ?", userID, start, end).
			Select("EXTRACT(MONTH FROM transaction_date) AS month, COALESCE(SUM(amount), 0) AS total").
			Group("month").Scan(&rows).Error; err != nil {
			return nil, err
		}
		out := map[int]float64{}
		for _, r := range rows {
			out[r.Month] = r.Total
		}
		return out, nil
	}
	income, err := group(&model.Income{})
	if err != nil {
		return nil, err
	}
	expense, err := group(&model.Expense{})
	if err != nil {
		return nil, err
	}

	items := make([]MonthlyChartItem, 12)
	for i := 1; i <= 12; i++ {
		items[i-1] = MonthlyChartItem{
			Month:   time.Date(year, time.Month(i), 1, 0, 0, 0, 0, time.UTC).Format("2006-01"),
			Income:  income[i],
			Expense: expense[i],
		}
	}
	return items, nil
}

func (s *DashboardService) CategoryBreakdown(userID uuid.UUID, period, cycle, startDate, endDate string) ([]BreakdownItem, []BreakdownItem, error) {
	r, err := s.resolvePeriod(userID, period, cycle, startDate, endDate)
	if err != nil {
		return nil, nil, err
	}
	type row struct {
		Label string
		Total float64
	}
	group := func(model any, column string) ([]row, error) {
		var rows []row
		q := s.db.Model(model).Where("user_id = ?", userID)
		if !r.Start.IsZero() {
			q = q.Where("transaction_date >= ?", r.Start)
		}
		if !r.End.IsZero() {
			q = q.Where("transaction_date < ?", r.End)
		}
		err := q.Select(column + " AS label, COALESCE(SUM(amount), 0) AS total").
			Group(column).Order("total DESC").Scan(&rows).Error
		return rows, err
	}
	toItems := func(rows []row) []BreakdownItem {
		var sum float64
		for _, r := range rows {
			sum += r.Total
		}
		items := make([]BreakdownItem, len(rows))
		for i, r := range rows {
			p := 0.0
			if sum > 0 {
				p = r.Total / sum * 100
			}
			items[i] = BreakdownItem{Label: r.Label, Total: r.Total, Percentage: p}
		}
		return items
	}

	expenseRows, err := group(&model.Expense{}, "category")
	if err != nil {
		return nil, nil, err
	}
	incomeRows, err := group(&model.Income{}, "source")
	if err != nil {
		return nil, nil, err
	}
	return toItems(expenseRows), toItems(incomeRows), nil
}

func (s *DashboardService) RecentTransactions(userID uuid.UUID, limit int) ([]RecentTransaction, error) {
	if limit < 1 {
		limit = 10
	}
	if limit > 50 {
		limit = 50
	}
	type row struct {
		ID              uuid.UUID
		Type            string
		Amount          float64
		Label           string
		TransactionDate time.Time
		Description     *string
	}
	var rows []row
	incomeQ := s.db.Model(&model.Income{}).
		Select("id, 'income' AS type, amount, source AS label, transaction_date, description").
		Where("user_id = ?", userID)
	expenseQ := s.db.Model(&model.Expense{}).
		Select("id, 'expense' AS type, amount, category AS label, transaction_date, description").
		Where("user_id = ?", userID)
	union := s.db.Raw("(? UNION ALL ?) AS t", incomeQ, expenseQ)
	if err := s.db.Table("(?)", union).
		Order("transaction_date DESC, id DESC").Limit(limit).Scan(&rows).Error; err != nil {
		return nil, err
	}
	items := make([]RecentTransaction, len(rows))
	for i, r := range rows {
		items[i] = RecentTransaction{
			ID:              r.ID,
			Type:            r.Type,
			Amount:          r.Amount,
			Label:           r.Label,
			TransactionDate: r.TransactionDate,
			Description:     r.Description,
		}
	}
	return items, nil
}

func orDefault(v, def string) string {
	if v == "" {
		return def
	}
	return v
}

func formatDate(t time.Time) string {
	if t.IsZero() {
		return ""
	}
	return t.Format("2006-01-02")
}
