from datetime import datetime
from decimal import Decimal
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field

from app.models.payment import PaymentStatus


class CreatePaymentOrderRequest(BaseModel):
    appointment_id: int
    currency: str = Field(default="INR", max_length=10)


class CreatePaymentOrderResponse(BaseModel):
    payment_id: int
    appointment_id: int
    order_id: str
    amount: Decimal
    amount_paise: int
    currency: str
    key_id: str
    mode: str  # "razorpay_test" or "development_simulated"
    qr_available: bool = False
    qr_code_id: Optional[str] = None
    qr_image_url: Optional[str] = None
    qr_unavailable_reason: Optional[str] = None


class VerifyPaymentRequest(BaseModel):
    appointment_id: int
    razorpay_order_id: str
    razorpay_payment_id: str
    razorpay_signature: str
    payment_method: Optional[str] = None


class SimulatePaymentRequest(BaseModel):
    appointment_id: int
    razorpay_order_id: str
    payment_method: Optional[str] = "upi_test"


class PaymentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    appointment_id: int
    patient_id: int
    doctor_id: int
    amount: Decimal
    currency: str
    gateway: str
    gateway_order_id: Optional[str] = None
    gateway_payment_id: Optional[str] = None
    gateway_qr_id: Optional[str] = None
    gateway_qr_url: Optional[str] = None
    status: PaymentStatus
    payment_method: Optional[str] = None
    paid_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime


class DoctorEarningsSummary(BaseModel):
    total_earnings: Decimal
    pending_amount: Decimal = Decimal("0.00")
    refunded_amount: Decimal = Decimal("0.00")
    withdrawable_balance: Decimal = Decimal("0.00")
    payouts_supported: bool = False
    payout_notice: str = (
        "Earnings summary reflects verified consultation payments. Automated bank payouts/withdrawals are not enabled in this test gateway configuration."
    )
    currency: str = "INR"
    total_successful_payments: int
    pending_payments_count: int
    recent_payments: list[PaymentResponse] = Field(default_factory=list)
