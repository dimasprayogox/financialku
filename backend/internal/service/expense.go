package service

import (
	"errors"
	"strings"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"financialku/internal/model"
)

var (
	ErrExpenseNotFound = errors.New("expense not found")
	ErrInvalidCategory = errors.New("invalid category")
)

type ExpenseService struct {
	db *gorm.DB
}

func NewExpenseService(db *gorm.DB) *ExpenseService {
	return &ExpenseService{db: db}
}

type ExpenseInput struct {
	Amount          float64
	Category        string
	TransactionDate string
	Description     string
}

func (s *ExpenseService) validate(in ExpenseInput) (float64, string, time.Time, *string, error) {
	if in.Amount <= 0 {
		return 0, "", time.Time{}, nil, ErrInvalidAmount
	}
	category := strings.TrimSpace(in.Category)
	if !contains(model.ExpenseCategories, category) {
		return 0, "", time.Time{}, nil, ErrInvalidCategory
	}
	date, err := time.Parse("2006-01-02", strings.TrimSpace(in.TransactionDate))
	if err != nil {
		return 0, "", time.Time{}, nil, ErrInvalidTransactionAt
	}
	var desc *string
	if d := strings.TrimSpace(in.Description); d != "" {
		desc = &d
	}
	return in.Amount, category, date, desc, nil
}

func (s *ExpenseService) Create(userID uuid.UUID, in ExpenseInput) (model.Expense, error) {
	amount, category, date, desc, err := s.validate(in)
	if err != nil {
		return model.Expense{}, err
	}
	inc := model.Expense{
		ID:              uuid.New(),
		UserID:          userID,
		Amount:          amount,
		Category:        category,
		TransactionDate: date,
		Description:     desc,
	}
	if err := s.db.Create(&inc).Error; err != nil {
		return model.Expense{}, err
	}
	return inc, nil
}

func (s *ExpenseService) Get(userID, id uuid.UUID) (model.Expense, error) {
	var inc model.Expense
	if err := s.db.Where("id = ? AND user_id = ?", id, userID).First(&inc).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return model.Expense{}, ErrExpenseNotFound
		}
		return model.Expense{}, err
	}
	return inc, nil
}

func (s *ExpenseService) Update(userID, id uuid.UUID, in ExpenseInput) (model.Expense, error) {
	amount, category, date, desc, err := s.validate(in)
	if err != nil {
		return model.Expense{}, err
	}
	inc := model.Expense{
		ID:              id,
		Amount:          amount,
		Category:        category,
		TransactionDate: date,
		Description:     desc,
	}
	res := s.db.Model(&model.Expense{}).Where("id = ? AND user_id = ?", id, userID).Updates(&inc)
	if res.Error != nil {
		return model.Expense{}, res.Error
	}
	if res.RowsAffected == 0 {
		return model.Expense{}, ErrExpenseNotFound
	}
	return s.Get(userID, id)
}

func (s *ExpenseService) Delete(userID, id uuid.UUID) error {
	res := s.db.Where("id = ? AND user_id = ?", id, userID).Delete(&model.Expense{})
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return ErrExpenseNotFound
	}
	return nil
}

type ExpenseFilter struct {
	Page      int
	Limit     int
	Search    string
	StartDate string
	EndDate   string
	Category  string
}

type ExpenseListResult struct {
	Items      any   `json:"items"`
	Page       int   `json:"page"`
	Limit      int   `json:"limit"`
	Total      int64 `json:"total"`
	TotalPages int   `json:"total_pages"`
}

func (s *ExpenseService) List(userID uuid.UUID, f ExpenseFilter) (ExpenseListResult, error) {
	if f.Page < 1 {
		f.Page = 1
	}
	if f.Limit < 1 {
		f.Limit = 10
	}
	if f.Limit > 100 {
		f.Limit = 100
	}

	q := s.db.Model(&model.Expense{}).Where("user_id = ?", userID)
	if f.Search != "" {
		q = q.Where("description ILIKE ? OR category ILIKE ?", "%"+f.Search+"%", "%"+f.Search+"%")
	}
	if f.Category != "" {
		q = q.Where("category = ?", f.Category)
	}
	var start, end time.Time
	if f.StartDate != "" {
		d, err := time.Parse("2006-01-02", f.StartDate)
		if err != nil {
			return ExpenseListResult{}, ErrInvalidTransactionAt
		}
		start = d
		q = q.Where("transaction_date >= ?", d)
	}
	if f.EndDate != "" {
		d, err := time.Parse("2006-01-02", f.EndDate)
		if err != nil {
			return ExpenseListResult{}, ErrInvalidTransactionAt
		}
		end = d
		q = q.Where("transaction_date <= ?", d)
	}
	if !start.IsZero() && !end.IsZero() && start.After(end) {
		return ExpenseListResult{}, ErrInvalidDateRange
	}

	var total int64
	if err := q.Count(&total).Error; err != nil {
		return ExpenseListResult{}, err
	}

	var items []model.Expense
	if err := q.Order("transaction_date DESC, created_at DESC").Offset((f.Page - 1) * f.Limit).Limit(f.Limit).Find(&items).Error; err != nil {
		return ExpenseListResult{}, err
	}
	if items == nil {
		items = []model.Expense{}
	}
	totalPages := int(total) / f.Limit
	if int(total)%f.Limit != 0 {
		totalPages++
	}
	return ExpenseListResult{Items: items, Page: f.Page, Limit: f.Limit, Total: total, TotalPages: totalPages}, nil
}
