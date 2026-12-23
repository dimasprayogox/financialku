package model

import "github.com/google/uuid"

type AuthUser struct {
	ID        uuid.UUID `json:"id"`
	Name      string    `json:"name"`
	Email     string    `json:"email"`
	PaydayDay int       `json:"payday_day"`
}
