import hashlib
import hmac
import json
import logging
import uuid
from datetime import datetime, timezone
from decimal import Decimal
from typing import Any, Dict, Optional

import razorpay

from app.core.config import settings
from app.core.exceptions import BadRequestException

logger = logging.getLogger(__name__)


class PaymentService:
    """Razorpay Test Mode payment service with explicit development fallback."""

    def _get_client(self) -> Optional[razorpay.Client]:
        if settings.is_razorpay_configured:
            return razorpay.Client(
                auth=(settings.RAZORPAY_KEY_ID, settings.RAZORPAY_KEY_SECRET)
            )
        return None

    def create_order(
        self,
        amount: Decimal,
        currency: str,
        receipt: str,
        notes: Optional[Dict[str, str]] = None,
    ) -> Dict[str, Any]:
        amount_paise = int((amount * Decimal("100")).quantize(Decimal("1")))
        if amount_paise <= 0:
            raise BadRequestException("Payment amount must be greater than zero.")

        client = self._get_client()
        if client is not None:
            order = client.order.create(
                {
                    "amount": amount_paise,
                    "currency": currency.upper(),
                    "receipt": receipt,
                    "notes": notes or {},
                }
            )
            qr_available = False
            qr_code_id: Optional[str] = None
            qr_image_url: Optional[str] = None
            qr_unavailable_reason: Optional[str] = None

            try:
                qr = client.qrcode.create(
                    {
                        "type": "upi_qr",
                        "name": f"HealBytes {receipt}",
                        "usage": "single_use",
                        "fixed_amount": True,
                        "payment_amount": amount_paise,
                        "description": f"HealBytes Test Consultation ({receipt})",
                        "notes": {
                            **(notes or {}),
                            "order_id": str(order["id"]),
                        },
                    }
                )
                qr_code_id = qr.get("id")
                qr_image_url = qr.get("image_url")
                qr_available = bool(qr_code_id and qr_image_url)
                if not qr_available:
                    qr_unavailable_reason = (
                        "Razorpay test account returned a QR object without a scannable image URL."
                    )
            except Exception as exc:
                logger.info(
                    "Razorpay QR creation unavailable on configured test account: %s",
                    exc,
                )
                qr_unavailable_reason = (
                    f"Razorpay QR Codes API is unavailable on this test account ({exc}). "
                    "Using official Razorpay Test Checkout instead."
                )

            return {
                "order_id": order["id"],
                "amount_paise": order["amount"],
                "currency": order["currency"],
                "key_id": settings.RAZORPAY_KEY_ID,
                "mode": "razorpay_test",
                "qr_available": qr_available,
                "qr_code_id": qr_code_id,
                "qr_image_url": qr_image_url,
                "qr_unavailable_reason": qr_unavailable_reason,
            }

        # Development simulated mode when Razorpay keys are not configured
        simulated_order_id = f"order_dev_{uuid.uuid4().hex[:16]}"
        return {
            "order_id": simulated_order_id,
            "amount_paise": amount_paise,
            "currency": currency.upper(),
            "key_id": "rzp_test_dev_placeholder",
            "mode": "development_simulated",
            "qr_available": False,
            "qr_code_id": None,
            "qr_image_url": None,
            "qr_unavailable_reason": (
                "Razorpay test credentials (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET) are not configured."
            ),
        }

    def fetch_qr_captured_payment(self, qr_code_id: str) -> Optional[Dict[str, Any]]:
        """Query Razorpay QR payments API for a settled payment on the given QR code."""
        client = self._get_client()
        if client is None or not qr_code_id:
            return None
        try:
            res = client.qrcode.fetch_all_payments(qr_code_id)
            items = res.get("items", []) if isinstance(res, dict) else []
            for item in items:
                if item.get("status") in ("captured", "authorized"):
                    return item
        except Exception as exc:
            logger.debug("Unable to fetch QR payment status for %s: %s", qr_code_id, exc)
        return None

    def generate_expected_signature(self, order_id: str, payment_id: str) -> str:
        secret = (
            settings.RAZORPAY_KEY_SECRET
            if settings.is_razorpay_configured
            else settings.SECRET_KEY
        )
        message = f"{order_id}|{payment_id}".encode("utf-8")
        return hmac.new(secret.encode("utf-8"), message, hashlib.sha256).hexdigest()

    def verify_payment_signature(
        self, order_id: str, payment_id: str, signature: str
    ) -> bool:
        expected = self.generate_expected_signature(order_id, payment_id)
        return hmac.compare_digest(expected, signature)

    def verify_webhook_signature(self, raw_body: bytes, signature: str) -> bool:
        secret = settings.RAZORPAY_WEBHOOK_SECRET or (
            settings.RAZORPAY_KEY_SECRET
            if settings.is_razorpay_configured
            else settings.SECRET_KEY
        )
        expected = hmac.new(
            secret.encode("utf-8"), raw_body, hashlib.sha256
        ).hexdigest()
        return hmac.compare_digest(expected, signature)

    @staticmethod
    def parse_webhook_payload(raw_body: bytes) -> Dict[str, Any]:
        try:
            return json.loads(raw_body.decode("utf-8"))
        except Exception:
            raise BadRequestException("Invalid webhook JSON payload.")

    @staticmethod
    def utc_now() -> datetime:
        return datetime.now(timezone.utc)


payment_service = PaymentService()
