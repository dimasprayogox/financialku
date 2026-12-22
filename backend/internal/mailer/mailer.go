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
}

func New(host, port, username, password, from string) *Mailer {
	return &Mailer{host: host, port: port, username: username, password: password, from: from}
}

func (m *Mailer) SendOTP(to, purpose, code string) error {
	subject := "Kode verifikasi"
	if purpose == "login" {
		subject = "Kode verifikasi login"
	}
	if purpose == "reset" {
		subject = "Kode reset password"
	}
	msg := fmt.Sprintf("From: %s\r\nTo: %s\r\nSubject: %s\r\nMIME-Version: 1.0\r\nContent-Type: text/html; charset=UTF-8\r\n\r\n"+
		"<p>Kode OTP kamu:</p><h2>%s</h2><p>Berlaku 10 menit. Jangan bagikan kode ini.</p>",
		m.from, to, subject, code)

	auth := smtp.PlainAuth("", m.username, m.password, m.host)
	return smtp.SendMail(m.host+":"+m.port, auth, m.from, []string{to}, []byte(msg))
}
