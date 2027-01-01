package mailer

import (
	"fmt"
	"net/smtp"
)

// ponytail: no retry/queue; wrap with worker if delivery must be guaranteed
type Mailer struct {
	host     string
	port     string
	username string
	password string
	from     string
	domain   string
}

func New(host, port, username, password, from, domain string) *Mailer {
	return &Mailer{host: host, port: port, username: username, password: password, from: from, domain: domain}
}

func (m *Mailer) SendOTP(to, purpose, code string) error {
	msg := BuildOTPMessage(m.from, to, purpose, code, m.domain)

	auth := smtp.PlainAuth("", m.username, m.password, m.host)
	return smtp.SendMail(m.host+":"+m.port, auth, m.from, []string{to}, []byte(msg))
}

// BuildOTPMessage menyusun email OTP. Baris terakhir berformat
// "<kode> @<domain>" supaya kode tetap terbaca mesin autofill one-time-code
// dan jelas asal pengirimnya.
func BuildOTPMessage(from, to, purpose, code, domain string) string {
	subject := "Kode verifikasi"
	if purpose == "reset" {
		subject = "Kode reset password"
	}
	if domain == "" {
		domain = "financialku.dimaaspryg.my.id"
	}
	return fmt.Sprintf("From: %s\r\nTo: %s\r\nSubject: %s\r\nMIME-Version: 1.0\r\nContent-Type: text/html; charset=UTF-8\r\n\r\n"+
		"<p>Kode OTP kamu:</p><h2>%s</h2><p>Berlaku 10 menit. Jangan bagikan kode ini.</p><p>%s @%s</p>",
		from, to, subject, code, code, domain)
}
