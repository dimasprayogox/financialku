package handler

import (
	"errors"

	"github.com/gofiber/fiber/v3"
	"github.com/google/uuid"

	"financialku/internal/service"
	"financialku/pkg/response"
)

type IncomeHandler struct {
	svc *service.IncomeService
}

func NewIncomeHandler(svc *service.IncomeService) *IncomeHandler {
	return &IncomeHandler{svc: svc}
}

type incomeRequest struct {
	Amount          float64 `json:"amount"`
	Source          string  `json:"source"`
	TransactionDate string  `json:"transaction_date"`
	Description     string  `json:"description"`
}

func (h *IncomeHandler) validateErrKey(err error) (string, bool) {
	switch {
	case errors.Is(err, service.ErrInvalidAmount):
		return "amount", true
	case errors.Is(err, service.ErrInvalidSource):
		return "source", true
	case errors.Is(err, service.ErrInvalidTransactionAt):
		return "transaction_date", true
	case errors.Is(err, service.ErrInvalidDateRange):
		return "end_date", true
	}
	return "", false
}

func (h *IncomeHandler) Create(c fiber.Ctx) error {
	var req incomeRequest
	if err := c.Bind().Body(&req); err != nil {
		return response.Error(c, fiber.StatusBadRequest, "invalid payload")
	}

	inc, err := h.svc.Create(currentUserID(c), service.IncomeInput{
		Amount: req.Amount, Source: req.Source, TransactionDate: req.TransactionDate, Description: req.Description,
	})
	if err != nil {
		if key, ok := h.validateErrKey(err); ok {
			return response.ValidationError(c, "Validation failed", map[string]string{key: err.Error()})
		}
		return response.Error(c, fiber.StatusInternalServerError, "failed to create income")
	}
	return response.Success(c, fiber.StatusCreated, "Income created successfully", inc)
}

func (h *IncomeHandler) List(c fiber.Ctx) error {
	result, err := h.svc.List(currentUserID(c), service.IncomeFilter{
		Page:      parseQueryInt(c.Query("page"), 1),
		Limit:     parseQueryInt(c.Query("limit"), 10),
		Search:    c.Query("search"),
		StartDate: c.Query("start_date"),
		EndDate:   c.Query("end_date"),
		Source:    c.Query("source"),
	})
	if err != nil {
		if key, ok := h.validateErrKey(err); ok {
			return response.ValidationError(c, "Validation failed", map[string]string{key: err.Error()})
		}
		return response.Error(c, fiber.StatusInternalServerError, "failed to retrieve income data")
	}
	return response.Success(c, fiber.StatusOK, "Data retrieved successfully", result)
}

func (h *IncomeHandler) Get(c fiber.Ctx) error {
	id, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return response.ValidationError(c, "Validation failed", map[string]string{"id": "invalid id"})
	}
	inc, err := h.svc.Get(currentUserID(c), id)
	if err != nil {
		if errors.Is(err, service.ErrIncomeNotFound) {
			return response.Error(c, fiber.StatusNotFound, err.Error())
		}
		return response.Error(c, fiber.StatusInternalServerError, "failed to retrieve income data")
	}
	return response.Success(c, fiber.StatusOK, "Data retrieved successfully", inc)
}

func (h *IncomeHandler) Update(c fiber.Ctx) error {
	id, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return response.ValidationError(c, "Validation failed", map[string]string{"id": "invalid id"})
	}
	var req incomeRequest
	if err := c.Bind().Body(&req); err != nil {
		return response.Error(c, fiber.StatusBadRequest, "invalid payload")
	}

	inc, err := h.svc.Update(currentUserID(c), id, service.IncomeInput{
		Amount: req.Amount, Source: req.Source, TransactionDate: req.TransactionDate, Description: req.Description,
	})
	if err != nil {
		if errors.Is(err, service.ErrIncomeNotFound) {
			return response.Error(c, fiber.StatusNotFound, err.Error())
		}
		if key, ok := h.validateErrKey(err); ok {
			return response.ValidationError(c, "Validation failed", map[string]string{key: err.Error()})
		}
		return response.Error(c, fiber.StatusInternalServerError, "failed to update income")
	}
	return response.Success(c, fiber.StatusOK, "Income updated successfully", inc)
}

func (h *IncomeHandler) Delete(c fiber.Ctx) error {
	id, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return response.ValidationError(c, "Validation failed", map[string]string{"id": "invalid id"})
	}
	if err := h.svc.Delete(currentUserID(c), id); err != nil {
		if errors.Is(err, service.ErrIncomeNotFound) {
			return response.Error(c, fiber.StatusNotFound, err.Error())
		}
		return response.Error(c, fiber.StatusInternalServerError, "failed to delete income")
	}
	return response.Success(c, fiber.StatusOK, "Income deleted successfully", fiber.Map{})
}

func parseQueryInt(s string, def int) int {
	n := 0
	for _, ch := range s {
		if ch < '0' || ch > '9' {
			return def
		}
		n = n*10 + int(ch-'0')
	}
	if n < 1 {
		return def
	}
	return n
}
