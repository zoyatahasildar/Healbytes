from decimal import Decimal
import uuid
from typing import List, Optional

from fastapi import APIRouter, Depends, Header, Request, status
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.dependencies import require_doctor, require_patient
from app.core.exceptions import (
    BadRequestException,
    ConflictException,
    ForbiddenException,
    NotFoundException,
    UnauthorizedException,
)
from app.database.session import get_db
from app.models.appointment import Appointment, AppointmentStatus
from app.models.doctor_profile import DoctorProfile
from app.models.payment import Payment, PaymentStatus
from app.models.user import User
from app.schemas.payment import (
    CreatePaymentOrderRequest,
    CreatePaymentOrderResponse,
    DoctorEarningsSummary,
    PaymentResponse,
    SimulatePaymentRequest,
    VerifyPaymentRequest,
)
from app.services.email_service import email_service
from app.services.notification_service import create_notification
from app.services.payment_service import payment_service

router = APIRouter(tags=["Payments"])


@router.post(
    "/payments/create-order",
    response_model=CreatePaymentOrderResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a Razorpay test order for an approved appointment",
)
def create_payment_order(
    payload: CreatePaymentOrderRequest,
    current_user: User = Depends(require_patient),
    db: Session = Depends(get_db),
) -> CreatePaymentOrderResponse:
    appt = (
        db.query(Appointment)
        .filter(Appointment.id == payload.appointment_id)
        .first()
    )
    if not appt:
        raise NotFoundException("Appointment not found.")
    if appt.patient_id != current_user.id:
        raise ForbiddenException("You can only pay for your own appointments.")
    if appt.status not in (
        AppointmentStatus.APPROVED,
        AppointmentStatus.RESCHEDULED,
        AppointmentStatus.COMPLETED,
    ):
        raise BadRequestException(
            "Payment can only be initiated for approved appointments."
        )

    existing_success = (
        db.query(Payment)
        .filter(
            Payment.appointment_id == appt.id,
            Payment.status == PaymentStatus.SUCCESS,
        )
        .first()
    )
    if existing_success:
        raise ConflictException("This appointment has already been paid.")

    doc_profile = (
        db.query(DoctorProfile)
        .filter(DoctorProfile.user_id == appt.doctor_id)
        .first()
    )
    if not doc_profile or doc_profile.consultation_fee <= 0:
        raise BadRequestException("Doctor consultation fee is not configured.")

    amount = doc_profile.consultation_fee
    order_data = payment_service.create_order(
        amount=amount,
        currency=payload.currency,
        receipt=f"healbytes_appt_{appt.id}",
        notes={
            "appointment_id": str(appt.id),
            "patient_id": str(current_user.id),
            "doctor_id": str(appt.doctor_id),
        },
    )

    payment = Payment(
        appointment_id=appt.id,
        patient_id=current_user.id,
        doctor_id=appt.doctor_id,
        amount=amount,
        currency=order_data["currency"],
        gateway="razorpay",
        gateway_order_id=order_data["order_id"],
        status=PaymentStatus.PENDING,
    )
    db.add(payment)
    db.commit()
    db.refresh(payment)

    return CreatePaymentOrderResponse(
        payment_id=payment.id,
        appointment_id=appt.id,
        order_id=order_data["order_id"],
        amount=amount,
        amount_paise=order_data["amount_paise"],
        currency=order_data["currency"],
        key_id=order_data["key_id"],
        mode=order_data["mode"],
    )


@router.post(
    "/payments/verify",
    response_model=PaymentResponse,
    summary="Verify Razorpay payment signature and record payment status",
)
def verify_payment(
    payload: VerifyPaymentRequest,
    current_user: User = Depends(require_patient),
    db: Session = Depends(get_db),
) -> PaymentResponse:
    payment = (
        db.query(Payment)
        .filter(
            Payment.appointment_id == payload.appointment_id,
            Payment.gateway_order_id == payload.razorpay_order_id,
            Payment.patient_id == current_user.id,
        )
        .first()
    )
    if not payment:
        raise NotFoundException("Matching payment order not found.")
    if payment.status == PaymentStatus.SUCCESS:
        raise ConflictException("Payment has already been verified.")

    is_valid = payment_service.verify_payment_signature(
        order_id=payload.razorpay_order_id,
        payment_id=payload.razorpay_payment_id,
        signature=payload.razorpay_signature,
    )

    payment.gateway_payment_id = payload.razorpay_payment_id
    payment.gateway_signature = payload.razorpay_signature
    payment.payment_method = payload.payment_method

    if not is_valid:
        payment.status = PaymentStatus.FAILED
        db.commit()
        db.refresh(payment)

        email_service.send_payment_status_email(
            to_email=current_user.email,
            patient_name=current_user.full_name,
            amount=str(payment.amount),
            currency=payment.currency,
            status_str="FAILED",
            appointment_id=payment.appointment_id,
        )
        raise BadRequestException("Payment signature verification failed.")

    payment.status = PaymentStatus.SUCCESS
    payment.paid_at = payment_service.utc_now()

    create_notification(
        db=db,
        user_id=current_user.id,
        title="Payment Successful",
        message=f"Payment of {payment.currency} {payment.amount} for Appointment #{payment.appointment_id} succeeded.",
        notification_type="PAYMENT_SUCCESS",
        related_entity_id=payment.id,
        related_entity_type="payment",
    )
    create_notification(
        db=db,
        user_id=payment.doctor_id,
        title="Consultation Payment Received",
        message=f"{current_user.full_name} completed payment of {payment.currency} {payment.amount} for Appointment #{payment.appointment_id}.",
        notification_type="PAYMENT_RECEIVED",
        related_entity_id=payment.id,
        related_entity_type="payment",
    )

    db.commit()
    db.refresh(payment)

    email_service.send_payment_status_email(
        to_email=current_user.email,
        patient_name=current_user.full_name,
        amount=str(payment.amount),
        currency=payment.currency,
        status_str="SUCCESS",
        appointment_id=payment.appointment_id,
    )

    return PaymentResponse.model_validate(payment)


@router.post(
    "/payments/simulate-complete",
    response_model=PaymentResponse,
    summary="Complete a development-mode simulated test payment when Razorpay keys are not configured",
)
def simulate_complete_payment(
    payload: SimulatePaymentRequest,
    current_user: User = Depends(require_patient),
    db: Session = Depends(get_db),
) -> PaymentResponse:
    if settings.APP_ENV not in ("development", "test") or settings.is_razorpay_configured:
        raise ForbiddenException(
            "Simulated payment completion is disabled when a live gateway or non-development environment is active."
        )

    payment = (
        db.query(Payment)
        .filter(
            Payment.appointment_id == payload.appointment_id,
            Payment.gateway_order_id == payload.razorpay_order_id,
            Payment.patient_id == current_user.id,
        )
        .first()
    )
    if not payment:
        raise NotFoundException("Matching payment order not found.")
    if payment.status == PaymentStatus.SUCCESS:
        raise ConflictException("Payment has already been verified.")

    sim_payment_id = f"pay_dev_{uuid.uuid4().hex[:14]}"
    sim_sig = payment_service.generate_expected_signature(
        payload.razorpay_order_id, sim_payment_id
    )
    payment.gateway_payment_id = sim_payment_id
    payment.gateway_signature = sim_sig
    payment.payment_method = payload.payment_method or "upi_test"
    payment.status = PaymentStatus.SUCCESS
    payment.paid_at = payment_service.utc_now()

    create_notification(
        db=db,
        user_id=current_user.id,
        title="Payment Successful",
        message=f"Test payment of {payment.currency} {payment.amount} for Appointment #{payment.appointment_id} succeeded.",
        notification_type="PAYMENT_SUCCESS",
        related_entity_id=payment.id,
        related_entity_type="payment",
    )
    create_notification(
        db=db,
        user_id=payment.doctor_id,
        title="Consultation Payment Received",
        message=f"{current_user.full_name} completed test payment of {payment.currency} {payment.amount} for Appointment #{payment.appointment_id}.",
        notification_type="PAYMENT_RECEIVED",
        related_entity_id=payment.id,
        related_entity_type="payment",
    )
    db.commit()
    db.refresh(payment)
    return PaymentResponse.model_validate(payment)


@router.post(
    "/payments/webhook",
    summary="Handle Razorpay webhook events with signature verification",
)
async def razorpay_webhook(
    request: Request,
    x_razorpay_signature: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    raw_body = await request.body()
    if not x_razorpay_signature or not payment_service.verify_webhook_signature(
        raw_body, x_razorpay_signature
    ):
        raise UnauthorizedException("Invalid Razorpay webhook signature.")

    payload = payment_service.parse_webhook_payload(raw_body)
    event = payload.get("event", "")
    entity = (
        payload.get("payload", {}).get("payment", {}).get("entity", {})
    )
    order_id = entity.get("order_id")
    payment_id = entity.get("id")
    method = entity.get("method")

    if order_id:
        payment = (
            db.query(Payment)
            .filter(Payment.gateway_order_id == order_id)
            .first()
        )
        if payment:
            if event == "payment.captured":
                payment.status = PaymentStatus.SUCCESS
                payment.gateway_payment_id = payment_id
                payment.payment_method = method
                payment.paid_at = payment_service.utc_now()
            elif event == "payment.failed":
                payment.status = PaymentStatus.FAILED
                payment.gateway_payment_id = payment_id
            elif event == "refund.processed":
                payment.status = PaymentStatus.REFUNDED
            db.commit()

    return {"success": True, "event": event}


@router.get(
    "/payments/my",
    response_model=List[PaymentResponse],
    summary="List payment history for the authenticated patient",
)
def get_my_payments(
    current_user: User = Depends(require_patient),
    db: Session = Depends(get_db),
) -> List[PaymentResponse]:
    payments = (
        db.query(Payment)
        .filter(Payment.patient_id == current_user.id)
        .order_by(Payment.created_at.desc())
        .all()
    )
    return [PaymentResponse.model_validate(p) for p in payments]


@router.get(
    "/doctors/me/payments",
    response_model=List[PaymentResponse],
    summary="List payments received by the authenticated doctor",
)
def get_doctor_payments(
    current_user: User = Depends(require_doctor),
    db: Session = Depends(get_db),
) -> List[PaymentResponse]:
    payments = (
        db.query(Payment)
        .filter(Payment.doctor_id == current_user.id)
        .order_by(Payment.created_at.desc())
        .all()
    )
    return [PaymentResponse.model_validate(p) for p in payments]


@router.get(
    "/doctors/me/earnings",
    response_model=DoctorEarningsSummary,
    summary="Get earnings summary for the authenticated doctor",
)
def get_doctor_earnings(
    current_user: User = Depends(require_doctor),
    db: Session = Depends(get_db),
) -> DoctorEarningsSummary:
    payments = (
        db.query(Payment)
        .filter(Payment.doctor_id == current_user.id)
        .order_by(Payment.created_at.desc())
        .all()
    )
    successful = [p for p in payments if p.status == PaymentStatus.SUCCESS]
    pending = [p for p in payments if p.status == PaymentStatus.PENDING]
    refunded = [p for p in payments if p.status == PaymentStatus.REFUNDED]
    total = sum((p.amount for p in successful), Decimal("0.00"))
    pending_total = sum((p.amount for p in pending), Decimal("0.00"))
    refunded_total = sum((p.amount for p in refunded), Decimal("0.00"))

    return DoctorEarningsSummary(
        total_earnings=total,
        pending_amount=pending_total,
        refunded_amount=refunded_total,
        withdrawable_balance=Decimal("0.00"),
        payouts_supported=False,
        currency="INR",
        total_successful_payments=len(successful),
        pending_payments_count=len(pending),
        recent_payments=[PaymentResponse.model_validate(p) for p in payments[:10]],
    )
