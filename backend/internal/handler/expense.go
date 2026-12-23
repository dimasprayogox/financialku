package handler

import (
	"errors"

	"github.com/gofiber/fiber/v3"
	"github.com/google/uuid"

	"financialku/internal/service"
	"financialku/pkg/response"
)

type ExpenseHandler struct {
	svc *service.ExpenseService
}

func NewExpenseHandler(svc *service.ExpenseService) *ExpenseHandler {
	return &ExpenseHandler{svc: svc}
}

type expenseRequest struct {
	Amount          float64 `json:"amount"`
	Category        string  `json:"category"`
	TransactionDate string  `json:"transaction_date"`
	Description     string  `json:"description"`
}

func (h *ExpenseHandler) validateErrKey(err error) (string, bool) {
	switch {
	case errors.Is(err, service.ErrInvalidAmount):
		return "amount", true
	case errors.Is(err, service.ErrInvalidCategory):
		return "category", true
	case errors.Is(err, service.ErrInvalidTransactionAt):
		return "transaction_date", true
	case errors.Is(err, service.ErrInvalidDateRange):
		return "end_date", true
	}
	return "", false
}

func (h *ExpenseHandler) Create(c fiber.Ctx) error {
	var req expenseRequest
	if err := c.Bind().Body(&req); err != nil {
		return response.Error(c, fiber.StatusBadRequest, "invalid payload")
	}

	inc, err := h.svc.Create(currentUserID(c), service.ExpenseInput{
		Amount: req.Amount, Category: req.Category, TransactionDate: req.TransactionDate, Description: req.Description,
	})
	if err != nil {
		if key, ok := h.validateErrKey(err); ok {
			return response.ValidationError(c, "Validation failed", map[string]string{key: err.Error()})
		}
		return response.Error(c, fiber.StatusInternalServerError, "failed to create expense")
	}
	return response.Success(c, fiber.StatusCreated, "Expense created successfully", inc)
}

func (h *ExpenseHandler) List(c fiber.Ctx) error {
	result, err := h.svc.List(currentUserID(c), service.ExpenseFilter{
		Page:      parseQueryInt(c.Query("page"), 1),
		Limit:     parseQueryInt(c.Query("limit"), 10),
		Search:    c.Query("search"),
		StartDate: c.Query("start_date"),
		EndDate:   c.Query("end_date"),
		Category:  c.Query("category"),
	})
	if err != nil {
		if key, ok := h.validateErrKey(err); ok {
			return response.ValidationError(c, "Validation failed", map[string]string{key: err.Error()})
		}
		return response.Error(c, fiber.StatusInternalServerError, "failed to retrieve expense data")
	}
	return response.Success(c, fiber.StatusOK, "Data retrieved successfully", result)
}

func (h *ExpenseHandler) Get(c fiber.Ctx) error {
	id, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return response.ValidationError(c, "Validation failed", map[string]string{"id": "invalid id"})
	}
	inc, err := h.svc.Get(currentUserID(c), id)
	if err != nil {
		if errors.Is(err, service.ErrExpenseNotFound) {
			return response.Error(c, fiber.StatusNotFound, err.Error())
		}
		return response.Error(c, fiber.StatusInternalServerError, "failed to retrieve expense data")
	}
	return response.Success(c, fiber.StatusOK, "Data retrieved successfully", inc)
}

func (h *ExpenseHandler) Update(c fiber.Ctx) error {
	id, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return response.ValidationError(c, "Validation failed", map[string]string{"id": "invalid id"})
	}
	var req expenseRequest
	if err := c.Bind().Body(&req); err != nil {
		return response.Error(c, fiber.StatusBadRequest, "invalid payload")
	}

	inc, err := h.svc.Update(currentUserID(c), id, service.ExpenseInput{
		Amount: req.Amount, Category: req.Category, TransactionDate: req.TransactionDate, Description: req.Description,
	})
	if err != nil {
		if errors.Is(err, service.ErrExpenseNotFound) {
			return response.Error(c, fiber.StatusNotFound, err.Error())
		}
		if key, ok := h.validateErrKey(err); ok {
			return response.ValidationError(c, "Validation failed", map[string]string{key: err.Error()})
		}
		return response.Error(c, fiber.StatusInternalServerError, "failed to update expense")
	}
	return response.Success(c, fiber.StatusOK, "Expense updated successfully", inc)
}

func (h *ExpenseHandler) Delete(c fiber.Ctx) error {
	id, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return response.ValidationError(c, "Validation failed", map[string]string{"id": "invalid id"})
	}
	if err := h.svc.Delete(currentUserID(c), id); err != nil {
		if errors.Is(err, service.ErrExpenseNotFound) {
			return response.Error(c, fiber.StatusNotFound, err.Error())
		}
		return response.Error(c, fiber.StatusInternalServerError, "failed to delete expense")
	}
	return response.Success(c, fiber.StatusOK, "Expense deleted successfully", fiber.Map{})
}
