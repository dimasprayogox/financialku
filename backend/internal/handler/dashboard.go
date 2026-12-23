package handler

import (
	"errors"
	"strconv"
	"time"

	"github.com/gofiber/fiber/v3"

	"financialku/internal/model"
	"financialku/internal/service"
	"financialku/pkg/response"
)

type DashboardHandler struct {
	svc *service.DashboardService
}

func NewDashboardHandler(svc *service.DashboardService) *DashboardHandler {
	return &DashboardHandler{svc: svc}
}

func (h *DashboardHandler) periodErr(c fiber.Ctx, err error) bool {
	switch {
	case errors.Is(err, service.ErrInvalidPeriod):
		return true
	case errors.Is(err, service.ErrInvalidCycle):
		return true
	case errors.Is(err, service.ErrInvalidTransactionAt):
		return true
	case errors.Is(err, service.ErrInvalidDateRange):
		return true
	}
	return false
}

func (h *DashboardHandler) periodError(c fiber.Ctx, err error) error {
	switch {
	case errors.Is(err, service.ErrInvalidPeriod):
		return response.ValidationError(c, "Validation failed", map[string]string{"period": err.Error()})
	case errors.Is(err, service.ErrInvalidCycle):
		return response.ValidationError(c, "Validation failed", map[string]string{"cycle": err.Error()})
	case errors.Is(err, service.ErrInvalidDateRange):
		return response.ValidationError(c, "Validation failed", map[string]string{"end_date": err.Error()})
	default:
		return response.ValidationError(c, "Validation failed", map[string]string{"start_date": err.Error()})
	}
}

func (h *DashboardHandler) Summary(c fiber.Ctx) error {
	res, err := h.svc.Summary(currentUserID(c), c.Query("period"), c.Query("cycle"), c.Query("start_date"), c.Query("end_date"))
	if err != nil {
		if h.periodErr(c, err) {
			return h.periodError(c, err)
		}
		return response.Error(c, fiber.StatusInternalServerError, "failed to retrieve dashboard summary")
	}
	return response.Success(c, fiber.StatusOK, "Data retrieved successfully", res)
}

func (h *DashboardHandler) Chart(c fiber.Ctx) error {
	year := time.Now().Year()
	if y := c.Query("year"); y != "" {
		n, err := strconv.Atoi(y)
		if err != nil || n < 2000 || n > 2100 {
			return response.ValidationError(c, "Validation failed", map[string]string{"year": "invalid year"})
		}
		year = n
	}
	items, err := h.svc.YearlyChart(currentUserID(c), year)
	if err != nil {
		return response.Error(c, fiber.StatusInternalServerError, "failed to retrieve chart data")
	}
	return response.Success(c, fiber.StatusOK, "Data retrieved successfully", fiber.Map{"year": year, "items": items})
}

func (h *DashboardHandler) Categories(c fiber.Ctx) error {
	expenses, incomes, err := h.svc.CategoryBreakdown(currentUserID(c), c.Query("period"), c.Query("cycle"), c.Query("start_date"), c.Query("end_date"))
	if err != nil {
		if h.periodErr(c, err) {
			return h.periodError(c, err)
		}
		return response.Error(c, fiber.StatusInternalServerError, "failed to retrieve category data")
	}
	return response.Success(c, fiber.StatusOK, "Data retrieved successfully", fiber.Map{
		"expense_categories": expenses,
		"income_sources":     incomes,
	})
}

func (h *DashboardHandler) RecentTransactions(c fiber.Ctx) error {
	limit, _ := strconv.Atoi(c.Query("limit"))
	items, err := h.svc.RecentTransactions(currentUserID(c), limit)
	if err != nil {
		return response.Error(c, fiber.StatusInternalServerError, "failed to retrieve recent transactions")
	}
	return response.Success(c, fiber.StatusOK, "Data retrieved successfully", fiber.Map{"items": items})
}

func (h *DashboardHandler) Sources(c fiber.Ctx) error {
	return response.Success(c, fiber.StatusOK, "Data retrieved successfully", fiber.Map{"sources": model.IncomeSources})
}

func (h *DashboardHandler) ExpenseCategories(c fiber.Ctx) error {
	return response.Success(c, fiber.StatusOK, "Data retrieved successfully", fiber.Map{"categories": model.ExpenseCategories})
}
