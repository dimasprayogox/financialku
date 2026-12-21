package mailer

import (
	"fmt"

	"github.com/resend/resend-go/v4"
)

// ponytail: no retry/queue; wrap with worker if delivery must be guaranteed
type Mailer struct {
	client *resend.Client
	from   string
}

func New(apiKey, from string) *Mailer {
	return &Mailer{client: resend.NewClient(apiKey), from: from}
}

func (m *Mailer) SendOTP(to, purpose, code string) error {
	subject := "Kode verifikasi"
	if purpose == "login" {
		subject = "Kode verifikasi login"
	}
	_, err := m.client.Emails.Send(&resend.SendEmailRequest{
		From:    m.from,
		To:      []string{to},
		Subject: subject,
		Html:    fmt.Sprintf("<p>Kode OTP kamu:</p><h2>%s</h2><p>Berlaku 10 menit. Jangan bagikan kode ini.</p>", code),
	})
	return err
}
