import html
import logging
import smtplib
from datetime import date, time
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from typing import Any, Dict, Optional

from app.core.config import settings

logger = logging.getLogger("healbytes.email")


def _wrap_html_template(title: str, body_html: str, cta_url: Optional[str] = None, cta_label: str = "Open HealBytes Dashboard") -> str:
    cta_block = ""
    if cta_url:
        safe_url = html.escape(cta_url, quote=True)
        safe_label = html.escape(cta_label)
        cta_block = f"""
        <div style="margin: 24px 0;">
          <a href="{safe_url}" style="background-color: #0f766e; color: #ffffff; padding: 12px 22px; text-decoration: none; border-radius: 6px; font-weight: 600; display: inline-block;">
            {safe_label}
          </a>
        </div>
        """

    return f"""<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /></head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; background-color: #f4f7f9; margin: 0; padding: 24px; color: #1f2937;">
  <div style="max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 10px; overflow: hidden; border: 1px solid #e5e7eb;">
    <div style="background-color: #0f766e; color: #ffffff; padding: 20px 24px;">
      <h1 style="margin: 0; font-size: 20px; letter-spacing: 0.3px;">HealBytes</h1>
      <p style="margin: 4px 0 0; font-size: 13px; opacity: 0.9;">Healthcare Coordination Platform</p>
    </div>
    <div style="padding: 24px;">
      <h2 style="margin-top: 0; font-size: 18px; color: #111827;">{html.escape(title)}</h2>
      {body_html}
      {cta_block}
      <p style="font-size: 12px; color: #6b7280; margin-top: 28px; border-top: 1px solid #e5e7eb; padding-top: 16px;">
        This is an automated notification from HealBytes. Please do not reply directly to this email.
      </p>
    </div>
  </div>
</body>
</html>"""


class EmailService:
    """Reusable SMTP email service with safe development fallback."""

    def send_email(
        self,
        to_email: str,
        subject: str,
        html_content: str,
        text_content: Optional[str] = None,
    ) -> Dict[str, Any]:
        if not settings.is_email_configured:
            logger.info(
                "[EMAIL_DEV_LOG] SMTP credentials not configured; email NOT sent. "
                "to=%s subject=%r",
                to_email,
                subject,
            )
            return {"sent": False, "reason": "email_not_configured", "to": to_email}

        msg = MIMEMultipart("alternative")
        msg["Subject"] = subject
        msg["From"] = f"{settings.EMAIL_FROM_NAME} <{settings.EMAIL_FROM}>"
        msg["To"] = to_email

        if text_content:
            msg.attach(MIMEText(text_content, "plain", "utf-8"))
        msg.attach(MIMEText(html_content, "html", "utf-8"))

        try:
            with smtplib.SMTP(settings.EMAIL_HOST, settings.EMAIL_PORT, timeout=15) as server:
                if settings.EMAIL_USE_TLS:
                    server.starttls()
                server.login(settings.EMAIL_USERNAME, settings.EMAIL_PASSWORD)
                server.sendmail(settings.EMAIL_FROM, [to_email], msg.as_string())
            logger.info("Email sent successfully to=%s subject=%r", to_email, subject)
            return {"sent": True, "to": to_email}
        except Exception as exc:
            logger.error("Failed to send email to=%s subject=%r error=%s", to_email, subject, exc)
            return {"sent": False, "reason": str(exc), "to": to_email}

    def send_patient_welcome(self, to_email: str, patient_name: str) -> Dict[str, Any]:
        body = f"""
        <p>Hello <strong>{html.escape(patient_name)}</strong>,</p>
        <p>Welcome to HealBytes! Your patient account has been created successfully.</p>
        <p>You can now search verified doctors, book in-person or virtual appointments, and manage your care in one place.</p>
        """
        html_doc = _wrap_html_template(
            "Welcome to HealBytes",
            body,
            cta_url=f"{settings.FRONTEND_URL}/patient/login",
            cta_label="Go to Patient Portal",
        )
        return self.send_email(to_email, "Welcome to HealBytes", html_doc)

    def send_appointment_request_to_doctor(
        self,
        doctor_email: str,
        doctor_name: str,
        patient_name: str,
        appt_date: date,
        appt_time: time,
        consultation_type: str,
        reason: Optional[str] = None,
    ) -> Dict[str, Any]:
        reason_line = (
            f"<li><strong>Reason for visit:</strong> {html.escape(reason)}</li>"
            if reason
            else ""
        )
        body = f"""
        <p>Hello Dr. <strong>{html.escape(doctor_name)}</strong>,</p>
        <p>You have received a new appointment request that requires your approval:</p>
        <ul style="line-height: 1.7;">
          <li><strong>Patient:</strong> {html.escape(patient_name)}</li>
          <li><strong>Date:</strong> {appt_date.isoformat()}</li>
          <li><strong>Requested Time:</strong> {appt_time.strftime('%H:%M')}</li>
          <li><strong>Consultation Type:</strong> {html.escape(consultation_type)}</li>
          {reason_line}
        </ul>
        """
        html_doc = _wrap_html_template(
            "New Appointment Request",
            body,
            cta_url=f"{settings.FRONTEND_URL}/doctor/appointments",
            cta_label="Review in Doctor Dashboard",
        )
        return self.send_email(doctor_email, "New Appointment Request – HealBytes", html_doc)

    def send_appointment_approved_to_patient(
        self,
        patient_email: str,
        patient_name: str,
        doctor_name: str,
        appt_date: date,
        appt_time: time,
        consultation_type: str,
        meeting_link: Optional[str] = None,
    ) -> Dict[str, Any]:
        meeting_block = (
            f"<p><strong>Virtual Meeting Link:</strong> <a href=\"{html.escape(meeting_link, quote=True)}\">{html.escape(meeting_link)}</a></p>"
            if meeting_link
            else ""
        )
        body = f"""
        <p>Hello <strong>{html.escape(patient_name)}</strong>,</p>
        <p>Your appointment with Dr. <strong>{html.escape(doctor_name)}</strong> has been <strong>approved</strong>.</p>
        <ul style="line-height: 1.7;">
          <li><strong>Date:</strong> {appt_date.isoformat()}</li>
          <li><strong>Time:</strong> {appt_time.strftime('%H:%M')}</li>
          <li><strong>Consultation Type:</strong> {html.escape(consultation_type)}</li>
        </ul>
        {meeting_block}
        """
        html_doc = _wrap_html_template(
            "Appointment Approved",
            body,
            cta_url=f"{settings.FRONTEND_URL}/patient/appointments",
            cta_label="View Appointment",
        )
        return self.send_email(patient_email, "Appointment Approved – HealBytes", html_doc)

    def send_appointment_rejected_to_patient(
        self,
        patient_email: str,
        patient_name: str,
        doctor_name: str,
        appt_date: date,
        appt_time: time,
        reason: Optional[str] = None,
    ) -> Dict[str, Any]:
        reason_block = (
            f"<p><strong>Reason:</strong> {html.escape(reason)}</p>" if reason else ""
        )
        body = f"""
        <p>Hello <strong>{html.escape(patient_name)}</strong>,</p>
        <p>Unfortunately, your appointment request with Dr. <strong>{html.escape(doctor_name)}</strong> on {appt_date.isoformat()} at {appt_time.strftime('%H:%M')} was declined.</p>
        {reason_block}
        <p>You can choose another available slot from the HealBytes dashboard.</p>
        """
        html_doc = _wrap_html_template(
            "Appointment Request Declined",
            body,
            cta_url=f"{settings.FRONTEND_URL}/doctors",
            cta_label="Browse Available Slots",
        )
        return self.send_email(patient_email, "Appointment Update – HealBytes", html_doc)

    def send_appointment_rescheduled(
        self,
        to_email: str,
        recipient_name: str,
        other_party_name: str,
        appt_date: date,
        appt_time: time,
        status_label: str,
        cta_path: str = "/patient/appointments",
    ) -> Dict[str, Any]:
        body = f"""
        <p>Hello <strong>{html.escape(recipient_name)}</strong>,</p>
        <p>An appointment update ({html.escape(status_label)}) has been recorded with <strong>{html.escape(other_party_name)}</strong>.</p>
        <ul style="line-height: 1.7;">
          <li><strong>Date:</strong> {appt_date.isoformat()}</li>
          <li><strong>Time:</strong> {appt_time.strftime('%H:%M')}</li>
        </ul>
        """
        html_doc = _wrap_html_template(
            "Appointment Reschedule Update",
            body,
            cta_url=f"{settings.FRONTEND_URL}{cta_path}",
            cta_label="View Schedule",
        )
        return self.send_email(to_email, "Appointment Reschedule Update – HealBytes", html_doc)

    def send_appointment_cancelled(
        self,
        to_email: str,
        recipient_name: str,
        cancelled_by_name: str,
        appt_date: date,
        appt_time: time,
        reason: Optional[str] = None,
        cta_path: str = "/patient/appointments",
    ) -> Dict[str, Any]:
        reason_block = (
            f"<p><strong>Reason:</strong> {html.escape(reason)}</p>" if reason else ""
        )
        body = f"""
        <p>Hello <strong>{html.escape(recipient_name)}</strong>,</p>
        <p>Your appointment scheduled for {appt_date.isoformat()} at {appt_time.strftime('%H:%M')} was cancelled by <strong>{html.escape(cancelled_by_name)}</strong>.</p>
        {reason_block}
        """
        html_doc = _wrap_html_template(
            "Appointment Cancelled",
            body,
            cta_url=f"{settings.FRONTEND_URL}{cta_path}",
            cta_label="View Appointments",
        )
        return self.send_email(to_email, "Appointment Cancelled – HealBytes", html_doc)

    def send_new_message_notification(
        self,
        to_email: str,
        recipient_name: str,
        sender_name: str,
        cta_path: str = "/patient/messages",
    ) -> Dict[str, Any]:
        body = f"""
        <p>Hello <strong>{html.escape(recipient_name)}</strong>,</p>
        <p>You have received a new message from <strong>{html.escape(sender_name)}</strong> on HealBytes.</p>
        <p>Please sign in to your dashboard to read and reply securely.</p>
        """
        html_doc = _wrap_html_template(
            "New Message Received",
            body,
            cta_url=f"{settings.FRONTEND_URL}{cta_path}",
            cta_label="Open Messages",
        )
        return self.send_email(to_email, "New Message – HealBytes", html_doc)

    def send_prescription_issued(
        self,
        to_email: str,
        patient_name: str,
        doctor_name: str,
        prescription_id: int,
    ) -> Dict[str, Any]:
        body = f"""
        <p>Hello <strong>{html.escape(patient_name)}</strong>,</p>
        <p>Dr. <strong>{html.escape(doctor_name)}</strong> has issued a new prescription (#{prescription_id}) for your consultation.</p>
        <p>Log in to your HealBytes patient dashboard to view or download your prescription PDF.</p>
        """
        html_doc = _wrap_html_template(
            "New Prescription Available",
            body,
            cta_url=f"{settings.FRONTEND_URL}/patient/prescriptions",
            cta_label="View Prescription",
        )
        return self.send_email(to_email, "New Prescription Issued – HealBytes", html_doc)

    def send_payment_status_email(
        self,
        to_email: str,
        patient_name: str,
        amount: str,
        currency: str,
        status_str: str,
        appointment_id: int,
    ) -> Dict[str, Any]:
        is_success = status_str.upper() == "SUCCESS"
        heading = "Payment Successful" if is_success else "Payment Failed"
        subject = f"{heading} – HealBytes"
        body = f"""
        <p>Hello <strong>{html.escape(patient_name)}</strong>,</p>
        <p>Your payment for Appointment #{appointment_id} has status: <strong>{html.escape(status_str)}</strong>.</p>
        <p><strong>Amount:</strong> {html.escape(currency)} {html.escape(amount)}</p>
        """
        html_doc = _wrap_html_template(
            heading,
            body,
            cta_url=f"{settings.FRONTEND_URL}/patient/payments",
            cta_label="View Payment History",
        )
        return self.send_email(to_email, subject, html_doc)

    def send_password_reset(
        self,
        to_email: str,
        full_name: str,
        reset_url: str,
    ) -> Dict[str, Any]:
        body = f"""
        <p>Hello <strong>{html.escape(full_name)}</strong>,</p>
        <p>We received a request to reset the password for your HealBytes account.</p>
        <p>Use the link below within 30 minutes to choose a new password. If you did not request this, you can safely ignore this message.</p>
        """
        html_doc = _wrap_html_template(
            "Reset Your HealBytes Password",
            body,
            cta_url=reset_url,
            cta_label="Reset Password",
        )
        return self.send_email(to_email, "Password Reset Request – HealBytes", html_doc)


email_service = EmailService()
