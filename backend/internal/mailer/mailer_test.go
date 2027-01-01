package mailer

import (
	"strings"
	"testing"
)

func TestBuildOTPMessageEndsWithCodeAndDomain(t *testing.T) {
	msg := BuildOTPMessage("no-reply@dimaaspryg.my.id", "user@example.com", "register", "123456", "financialku.dimaaspryg.my.id")

	body := msg[strings.Index(msg, "\r\n\r\n")+4:]
	if !strings.Contains(body, "<h2>123456</h2>") {
		t.Fatalf("kode OTP harus tampil di body, dapat %q", body)
	}
	if !strings.HasSuffix(body, "<p>123456 @financialku.dimaaspryg.my.id</p>") {
		t.Fatalf("body harus diakhiri '<kode> @<domain>', dapat %q", body)
	}
	if !strings.Contains(msg, "Subject: Kode verifikasi") {
		t.Fatalf("subject register salah: %q", msg)
	}
}

func TestBuildOTPMessageResetSubjectAndDefaultDomain(t *testing.T) {
	msg := BuildOTPMessage("no-reply@dimaaspryg.my.id", "user@example.com", "reset", "654321", "")

	if !strings.Contains(msg, "Subject: Kode reset password") {
		t.Fatalf("subject reset salah: %q", msg)
	}
	if !strings.HasSuffix(msg, "<p>654321 @financialku.dimaaspryg.my.id</p>") {
		t.Fatalf("domain default harus dipakai, dapat %q", msg)
	}
}
