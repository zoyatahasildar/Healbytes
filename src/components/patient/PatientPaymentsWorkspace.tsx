"use client";

import * as React from "react";
import {
  CheckCircle2,
  CreditCard,
  Info,
  Loader2,
  QrCode,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { usePortalNotifications, useToast } from "@/context";
import { usePatientAuth } from "@/hooks";
import {
  formatDateOnly,
  formatDateTime,
  formatTimeOnly,
} from "@/lib/formatters";
import { patientAppointmentsService } from "@/services";
import {
  paymentsService,
  type PaymentOrderResult,
} from "@/services/payments/payments.service";
import type { PatientAppointment, PatientPayment } from "@/types";
import { PageHeader } from "@/components/layout";
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Modal,
} from "@/components/ui";

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
    };
  }
}

function loadRazorpayCheckoutScript(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);

  return new Promise((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );
    if (existing) {
      existing.addEventListener("load", () => resolve(Boolean(window.Razorpay)), {
        once: true,
      });
      existing.addEventListener("error", () => resolve(false), { once: true });
      return;
    }

    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export function PatientPaymentsWorkspace() {
  const { accessToken: token, user, profile } = usePatientAuth();
  const { showToast } = useToast();
  const notifCtx = usePortalNotifications();

  const [payments, setPayments] = React.useState<PatientPayment[]>([]);
  const [appointments, setAppointments] = React.useState<PatientAppointment[]>(
    []
  );
  const [isLoading, setIsLoading] = React.useState(true);
  const [payingApptId, setPayingApptId] = React.useState<number | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<string | null>(null);

  const [activeOrder, setActiveOrder] = React.useState<{
    order: PaymentOrderResult;
    appointment: PatientAppointment;
  } | null>(null);
  const [isProcessingCheckout, setIsProcessingCheckout] = React.useState(false);
  const [isPollingQr, setIsPollingQr] = React.useState(false);

  const loadData = React.useCallback(async () => {
    if (!token) return;
    setIsLoading(true);
    setError(null);
    try {
      const [payRes, apptRes] = await Promise.all([
        paymentsService.listMyPayments(token),
        patientAppointmentsService.listAppointments(undefined, {
          token,
          role: "PATIENT",
        }),
      ]);
      setPayments(payRes.data);
      setAppointments(apptRes.data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load consultation billing and payment history."
      );
    } finally {
      setIsLoading(false);
    }
  }, [token]);

  React.useEffect(() => {
    if (!token) return;
    let active = true;
    async function hydrate() {
      try {
        const [payRes, apptRes] = await Promise.all([
          paymentsService.listMyPayments(token),
          patientAppointmentsService.listAppointments(undefined, {
            token: token ?? undefined,
            role: "PATIENT",
          }),
        ]);
        if (!active) return;
        setPayments(payRes.data);
        setAppointments(apptRes.data);
        setError(null);
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load consultation billing and payment history."
        );
      } finally {
        if (active) setIsLoading(false);
      }
    }
    void hydrate();
    return () => {
      active = false;
    };
  }, [token]);

  const paidAppointmentIds = React.useMemo(() => {
    return new Set(
      payments.filter((p) => p.status === "SUCCESS").map((p) => p.appointmentId)
    );
  }, [payments]);

  const payableAppointments = React.useMemo(() => {
    return appointments.filter(
      (a) =>
        (a.status === "APPROVED" ||
          a.status === "RESCHEDULED" ||
          a.status === "COMPLETED") &&
        !paidAppointmentIds.has(a.id)
    );
  }, [appointments, paidAppointmentIds]);

  const handlePaymentSettled = React.useCallback(
    (settled: PatientPayment, isSimulated: boolean) => {
      setPayments((prev) => {
        const exists = prev.some((p) => p.id === settled.id);
        return exists
          ? prev.map((p) => (p.id === settled.id ? settled : p))
          : [settled, ...prev];
      });
      setActiveOrder(null);
      const msg = isSimulated
        ? `Development test payment of ${settled.currency} ${settled.amount} recorded for Appointment #${settled.appointmentId}.`
        : `Verified Razorpay test payment of ${settled.currency} ${settled.amount} completed for Appointment #${settled.appointmentId}.`;
      setFeedback(msg);
      showToast({
        variant: "success",
        title: "Payment Completed",
        message: msg,
      });
      void notifCtx?.refreshNotifications();
    },
    [notifCtx, showToast]
  );

  // Poll Razorpay QR payment status automatically when a genuine QR code is active
  React.useEffect(() => {
    if (
      !activeOrder ||
      !token ||
      activeOrder.order.mode !== "razorpay_test" ||
      !activeOrder.order.qrAvailable
    ) {
      return;
    }

    let cancelled = false;
    const paymentId = activeOrder.order.paymentId;

    const interval = window.setInterval(() => {
      setIsPollingQr(true);
      paymentsService
        .getPaymentStatus(paymentId, token)
        .then((res) => {
          if (cancelled) return;
          if (res.data.status === "SUCCESS") {
            handlePaymentSettled(res.data, false);
          } else if (res.data.status === "FAILED") {
            setError("Razorpay test payment failed or expired.");
            setActiveOrder(null);
          }
        })
        .catch(() => undefined)
        .finally(() => {
          if (!cancelled) setIsPollingQr(false);
        });
    }, 3000);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [activeOrder, handlePaymentSettled, token]);

  const handlePayNow = async (appt: PatientAppointment) => {
    if (!token) return;
    setError(null);
    setFeedback(null);
    setPayingApptId(appt.id);
    try {
      const orderRes = await paymentsService.createOrder(appt.id, "INR", token);
      setActiveOrder({
        order: orderRes.data,
        appointment: appt,
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Unable to initiate consultation payment right now.";
      setError(msg);
      showToast({
        variant: "error",
        title: "Payment Initialization Failed",
        message: msg,
      });
    } finally {
      setPayingApptId(null);
    }
  };

  const handleLaunchRazorpayCheckout = async () => {
    if (!activeOrder || !token) return;
    const { order, appointment } = activeOrder;
    setIsProcessingCheckout(true);
    setError(null);

    try {
      const loaded = await loadRazorpayCheckoutScript();
      if (!loaded || !window.Razorpay) {
        throw new Error(
          "Unable to load Razorpay Test Checkout script. Check network access."
        );
      }

      const rzp = new window.Razorpay({
        key: order.keyId,
        amount: order.amountPaise,
        currency: order.currency,
        name: "HealBytes Healthcare (TEST MODE)",
        description: `Consultation Fee — Appointment #${appointment.id}`,
        order_id: order.orderId,
        prefill: {
          name: profile?.fullName || user?.fullName || "",
          email: profile?.email || user?.email || "",
          contact: profile?.phoneNumber || user?.phoneNumber || "",
        },
        theme: { color: "#0284c7" },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          try {
            const verified = await paymentsService.verifyPayment(
              {
                appointmentId: appointment.id,
                orderId: response.razorpay_order_id,
                paymentId: response.razorpay_payment_id,
                signature: response.razorpay_signature,
                paymentMethod: "razorpay_test",
              },
              token
            );
            handlePaymentSettled(verified.data, false);
          } catch (verifyErr) {
            const msg =
              verifyErr instanceof Error
                ? verifyErr.message
                : "Server signature verification failed.";
            setError(msg);
            showToast({
              variant: "error",
              title: "Verification Failed",
              message: msg,
            });
          } finally {
            setIsProcessingCheckout(false);
          }
        },
        modal: {
          ondismiss: () => setIsProcessingCheckout(false),
        },
      });
      rzp.open();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Unable to open Razorpay Test Checkout.";
      setError(msg);
      setIsProcessingCheckout(false);
    }
  };

  const handleCompleteSimulated = async () => {
    if (!activeOrder || !token) return;
    setIsProcessingCheckout(true);
    setError(null);
    try {
      const completed = await paymentsService.simulateCompleteOrder(
        {
          appointmentId: activeOrder.appointment.id,
          orderId: activeOrder.order.orderId,
          paymentMethod: "upi_test_sim",
        },
        token
      );
      handlePaymentSettled(completed.data, true);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Unable to complete development test payment.";
      setError(msg);
      showToast({
        variant: "error",
        title: "Payment Failed",
        message: msg,
      });
    } finally {
      setIsProcessingCheckout(false);
    }
  };

  const handleCheckQrStatusNow = async () => {
    if (!activeOrder || !token) return;
    setIsPollingQr(true);
    try {
      const res = await paymentsService.getPaymentStatus(
        activeOrder.order.paymentId,
        token
      );
      if (res.data.status === "SUCCESS") {
        handlePaymentSettled(res.data, false);
      } else {
        showToast({
          variant: "info",
          title: "Awaiting Payment",
          message: "QR payment has not been captured yet.",
        });
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to check payment status."
      );
    } finally {
      setIsPollingQr(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Payments & Billing"
        description="Complete pending consultation fees and review verified payment receipts."
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isLoading}
            onClick={() => void loadData()}
            leftIcon={<RefreshCw className="h-4 w-4" />}
          >
            Refresh
          </Button>
        }
      />

      <Alert variant="info" title="TEST MODE — No real money will be deducted.">
        Consultation payments run in gateway TEST MODE only. Real bank accounts
        and cards are never charged.
      </Alert>

      {error && (
        <Alert variant="error" title="Payment error">
          {error}
        </Alert>
      )}
      {feedback && (
        <Alert variant="success" title="Payment recorded">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4" />
            {feedback}
          </span>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Pending Consultation Payments</CardTitle>
            <CardDescription>
              Approved consultations awaiting payment
            </CardDescription>
          </div>
          <Badge variant={payableAppointments.length > 0 ? "warning" : "teal"}>
            {payableAppointments.length} pending
          </Badge>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex items-center justify-center gap-2 py-8 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-sky-600" />
              Checking pending fees...
            </div>
          ) : payableAppointments.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-6 py-8 text-center text-xs text-slate-500">
              <ShieldCheck className="mx-auto mb-2 h-5 w-5 text-teal-600" />
              All approved and completed consultations are settled.
            </div>
          ) : (
            <div className="space-y-3">
              {payableAppointments.map((appt) => (
                <div
                  key={appt.id}
                  className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {appt.doctor?.fullName
                        ? `Dr. ${appt.doctor.fullName}`
                        : `Doctor #${appt.doctorId}`}{" "}
                      • Appt #{appt.id}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {formatDateOnly(appt.appointmentDate)} at{" "}
                      {formatTimeOnly(appt.startTime)} •{" "}
                      {appt.consultationType === "VIRTUAL"
                        ? "Virtual Video"
                        : "In-Person"}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    isLoading={payingApptId === appt.id}
                    onClick={() => void handlePayNow(appt)}
                    leftIcon={<QrCode className="h-4 w-4" />}
                  >
                    Pay Consultation Fee
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Payment History</CardTitle>
            <CardDescription>
              {payments.length} recorded transaction(s)
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          {payments.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-6 py-10 text-center text-xs text-slate-500">
              No payment receipts recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <th className="py-3 pr-4">Receipt</th>
                    <th className="py-3 pr-4">Appointment</th>
                    <th className="py-3 pr-4">Amount</th>
                    <th className="py-3 pr-4">Method</th>
                    <th className="py-3 pr-4">Status</th>
                    <th className="py-3">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {payments.map((p) => (
                    <tr key={p.id}>
                      <td className="py-3.5 pr-4 font-mono text-xs text-slate-700">
                        #{p.id}
                      </td>
                      <td className="py-3.5 pr-4 font-medium text-slate-900">
                        Appt #{p.appointmentId}
                      </td>
                      <td className="py-3.5 pr-4 font-semibold text-slate-900">
                        {p.currency} {p.amount.toLocaleString()}
                      </td>
                      <td className="py-3.5 pr-4 uppercase text-xs text-slate-600">
                        {p.paymentMethod || p.gateway}
                      </td>
                      <td className="py-3.5 pr-4">
                        <Badge
                          variant={
                            p.status === "SUCCESS"
                              ? "success"
                              : p.status === "FAILED"
                                ? "danger"
                                : "warning"
                          }
                          dot
                        >
                          {p.status}
                        </Badge>
                      </td>
                      <td className="py-3.5 text-xs text-slate-500">
                        {formatDateTime(p.paidAt || p.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {activeOrder && (
        <Modal
          isOpen={Boolean(activeOrder)}
          onClose={() => {
            if (!isProcessingCheckout) setActiveOrder(null);
          }}
          title="Consultation Payment (TEST MODE)"
          description={`Appointment #${activeOrder.appointment.id} • Order ${activeOrder.order.orderId}`}
          size="md"
          footer={
            <div className="flex w-full items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-500">
                TEST MODE — No real money will be deducted.
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isProcessingCheckout}
                onClick={() => setActiveOrder(null)}
              >
                Close
              </Button>
            </div>
          }
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase">
                  Amount Due
                </p>
                <p className="mt-0.5 text-xl font-bold text-slate-900">
                  {activeOrder.order.currency}{" "}
                  {activeOrder.order.amount.toLocaleString()}
                </p>
              </div>
              <Badge
                variant={
                  activeOrder.order.mode === "razorpay_test" ? "teal" : "warning"
                }
              >
                {activeOrder.order.mode === "razorpay_test"
                  ? "Razorpay Test Mode"
                  : "Development Simulation"}
              </Badge>
            </div>

            <Alert
              variant="info"
              title="TEST MODE — No real money will be deducted."
            >
              This transaction is strictly for prototype verification.
            </Alert>

            {activeOrder.order.mode === "razorpay_test" ? (
              activeOrder.order.qrAvailable && activeOrder.order.qrImageUrl ? (
                <div className="space-y-4 rounded-xl border border-teal-200 bg-white p-4 text-center">
                  <p className="text-sm font-semibold text-slate-900">
                    Scan Razorpay Test UPI QR Code
                  </p>
                  <div className="mx-auto flex w-fit items-center justify-center rounded-xl border border-slate-200 bg-white p-3 shadow-xs">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={activeOrder.order.qrImageUrl}
                      alt="Razorpay Test UPI QR Code"
                      className="h-56 w-56 object-contain"
                    />
                  </div>
                  <p className="text-xs text-slate-500">
                    QR ID:{" "}
                    <span className="font-mono">
                      {activeOrder.order.qrCodeId}
                    </span>
                    {isPollingQr ? " • Checking payment status..." : ""}
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      isLoading={isPollingQr}
                      onClick={() => void handleCheckQrStatusNow()}
                      leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                    >
                      Verify QR Payment Status
                    </Button>
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      isLoading={isProcessingCheckout}
                      onClick={() => void handleLaunchRazorpayCheckout()}
                      leftIcon={<CreditCard className="h-3.5 w-3.5" />}
                    >
                      Open Razorpay Test Checkout
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
                  <Alert
                    variant="warning"
                    title="Razorpay QR API unavailable on test account"
                  >
                    {activeOrder.order.qrUnavailableReason ||
                      "Direct QR code generation is unavailable on this Razorpay test account. Use official Razorpay Test Checkout (supports Test UPI / QR / Card) below."}
                  </Alert>
                  <Button
                    type="button"
                    variant="primary"
                    className="w-full"
                    isLoading={isProcessingCheckout}
                    onClick={() => void handleLaunchRazorpayCheckout()}
                    leftIcon={<CreditCard className="h-4 w-4" />}
                  >
                    Proceed with Official Razorpay Test Checkout
                  </Button>
                </div>
              )
            ) : (
              <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/40 p-4">
                <div className="flex items-start gap-2.5 text-xs text-amber-900">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <div className="space-y-1">
                    <p className="font-semibold">
                      Razorpay Test Credentials Not Configured
                    </p>
                    <p>
                      {activeOrder.order.qrUnavailableReason ||
                        "Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in backend/.env to enable live Razorpay Test QR & Checkout."}
                    </p>
                    <p className="text-amber-800">
                      Development simulation records a test transaction locally
                      in PostgreSQL and is never represented as a live Razorpay
                      verified payment.
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="primary"
                  className="w-full"
                  isLoading={isProcessingCheckout}
                  onClick={() => void handleCompleteSimulated()}
                  leftIcon={<CheckCircle2 className="h-4 w-4" />}
                >
                  Complete Development Test Payment (Simulated)
                </Button>
              </div>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
