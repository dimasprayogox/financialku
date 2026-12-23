package model

import (
	"time"

	"github.com/google/uuid"
)

var ExpenseCategories = []string{"Makanan", "Tempat Tinggal", "BBM", "Rokok", "Belanja", "Tagihan", "Kesehatan", "Hiburan", "Pendidikan", "Lainnya"}

type Expense struct {
	ID              uuid.UUID `gorm:"type:uuid;primaryKey" json:"id"`
	UserID          uuid.UUID `gorm:"type:uuid;not null;index" json:"-"`
	Amount          float64   `gorm:"type:decimal(15,2);not null" json:"amount"`
	Category        string    `gorm:"type:varchar(100);not null" json:"category"`
	TransactionDate time.Time `gorm:"type:date;not null" json:"transaction_date"`
	Description     *string   `gorm:"type:text" json:"description"`
	CreatedAt       time.Time `gorm:"not null" json:"created_at"`
	UpdatedAt       time.Time `gorm:"not null" json:"updated_at"`
}

func (Expense) TableName() string { return "expenses" }
