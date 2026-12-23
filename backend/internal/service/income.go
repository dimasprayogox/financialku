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
	ErrIncomeNotFound       = errors.New("income not found")
	ErrInvalidAmount        = errors.New("amount must be greater than 0")
	ErrInvalidSource        = errors.New("invalid source")
	ErrInvalidDateRange     = errors.New("start_date must not be after end_date")
	ErrInvalidTransactionAt = errors.New("transaction_date must be in YYYY-MM-DD format")
)

type IncomeService struct {
	db *gorm.DB
}

func NewIncomeService(db *gorm.DB) *IncomeService {
	return &IncomeService{db: db}
}

type IncomeInput struct {
	Amount          float64
	Source          string
	TransactionDate string
	Description     string
}

func (s *IncomeService) validate(in IncomeInput) (float64, string, time.Time, *string, error) {
	if in.Amount <= 0 {
		return 0, "", time.Time{}, nil, ErrInvalidAmount
	}
	source := strings.TrimSpace(in.Source)
	if !contains(model.IncomeSources, source) {
		return 0, "", time.Time{}, nil, ErrInvalidSource
	}
	date, err := time.Parse("2006-01-02", strings.TrimSpace(in.TransactionDate))
	if err != nil {
		return 0, "", time.Time{}, nil, ErrInvalidTransactionAt
	}
	var desc *string
	if d := strings.TrimSpace(in.Description); d != "" {
		desc = &d
	}
	return in.Amount, source, date, desc, nil
}

func (s *IncomeService) Create(userID uuid.UUID, in IncomeInput) (model.Income, error) {
	amount, source, date, desc, err := s.validate(in)
	if err != nil {
		return model.Income{}, err
	}
	inc := model.Income{
		ID:              uuid.New(),
		UserID:          userID,
		Amount:          amount,
		Source:          source,
		TransactionDate: date,
		Description:     desc,
	}
	if err := s.db.Create(&inc).Error; err != nil {
		return model.Income{}, err
	}
	return inc, nil
}

func (s *IncomeService) Get(userID, id uuid.UUID) (model.Income, error) {
	var inc model.Income
	if err := s.db.Where("id = ? AND user_id = ?", id, userID).First(&inc).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return model.Income{}, ErrIncomeNotFound
		}
		return model.Income{}, err
	}
	return inc, nil
}

func (s *IncomeService) Update(userID, id uuid.UUID, in IncomeInput) (model.Income, error) {
	amount, source, date, desc, err := s.validate(in)
	if err != nil {
		return model.Income{}, err
	}
	inc := model.Income{
		ID:              id,
		Amount:          amount,
		Source:          source,
		TransactionDate: date,
		Description:     desc,
	}
	res := s.db.Model(&model.Income{}).Where("id = ? AND user_id = ?", id, userID).Updates(&inc)
	if res.Error != nil {
		return model.Income{}, res.Error
	}
	if res.RowsAffected == 0 {
		return model.Income{}, ErrIncomeNotFound
	}
	return s.Get(userID, id)
}

func (s *IncomeService) Delete(userID, id uuid.UUID) error {
	res := s.db.Where("id = ? AND user_id = ?", id, userID).Delete(&model.Income{})
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return ErrIncomeNotFound
	}
	return nil
}

type IncomeFilter struct {
	Page      int
	Limit     int
	Search    string
	StartDate string
	EndDate   string
	Source    string
}

type IncomeListResult struct {
	Items      any   `json:"items"`
	Page       int   `json:"page"`
	Limit      int   `json:"limit"`
	Total      int64 `json:"total"`
	TotalPages int   `json:"total_pages"`
}

func (s *IncomeService) List(userID uuid.UUID, f IncomeFilter) (IncomeListResult, error) {
	if f.Page < 1 {
		f.Page = 1
	}
	if f.Limit < 1 {
		f.Limit = 10
	}
	if f.Limit > 100 {
		f.Limit = 100
	}

	q := s.db.Model(&model.Income{}).Where("user_id = ?", userID)
	if f.Search != "" {
		q = q.Where("description ILIKE ? OR source ILIKE ?", "%"+f.Search+"%", "%"+f.Search+"%")
	}
	if f.Source != "" {
		q = q.Where("source = ?", f.Source)
	}
	var start, end time.Time
	if f.StartDate != "" {
		d, err := time.Parse("2006-01-02", f.StartDate)
		if err != nil {
			return IncomeListResult{}, ErrInvalidTransactionAt
		}
		start = d
		q = q.Where("transaction_date >= ?", d)
	}
	if f.EndDate != "" {
		d, err := time.Parse("2006-01-02", f.EndDate)
		if err != nil {
			return IncomeListResult{}, ErrInvalidTransactionAt
		}
		end = d
		q = q.Where("transaction_date <= ?", d)
	}
	if !start.IsZero() && !end.IsZero() && start.After(end) {
		return IncomeListResult{}, ErrInvalidDateRange
	}

	var total int64
	if err := q.Count(&total).Error; err != nil {
		return IncomeListResult{}, err
	}

	var items []model.Income
	if err := q.Order("transaction_date DESC, created_at DESC").Offset((f.Page - 1) * f.Limit).Limit(f.Limit).Find(&items).Error; err != nil {
		return IncomeListResult{}, err
	}
	if items == nil {
		items = []model.Income{}
	}
	totalPages := int(total) / f.Limit
	if int(total)%f.Limit != 0 {
		totalPages++
	}
	return IncomeListResult{Items: items, Page: f.Page, Limit: f.Limit, Total: total, TotalPages: totalPages}, nil
}

func contains(list []string, v string) bool {
	for _, x := range list {
		if x == v {
			return true
		}
	}
	return false
}
