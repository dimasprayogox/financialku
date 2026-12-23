package model

import (
	"time"

	"github.com/google/uuid"
)

var IncomeSources = []string{"Gaji", "Freelance", "Bonus", "Bisnis", "Hadiah", "THR", "Lainnya"}

type Income struct {
	ID              uuid.UUID `gorm:"type:uuid;primaryKey" json:"id"`
	UserID          uuid.UUID `gorm:"type:uuid;not null;index" json:"-"`
	Amount          float64   `gorm:"type:decimal(15,2);not null" json:"amount"`
	Source          string    `gorm:"type:varchar(100);not null" json:"source"`
	TransactionDate time.Time `gorm:"type:date;not null" json:"transaction_date"`
	Description     *string   `gorm:"type:text" json:"description"`
	CreatedAt       time.Time `gorm:"not null" json:"created_at"`
	UpdatedAt       time.Time `gorm:"not null" json:"updated_at"`
}

func (Income) TableName() string { return "incomes" }
