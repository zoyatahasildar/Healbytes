"use client";

import * as React from "react";
import {
  CheckCircle2,
  CreditCard,
  Loader2,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { usePatientAuth } from "@/hooks";
import { formatDateOnly, formatDateTime, formatTimeOnly } from "@/lib/formatters";
import { patientAppointmentsService } from "@/services";
import { paymentsService } from "@/services/payments/payments.service";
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
} from "@/components/ui";

export function PatientPaymentsWorkspace() {
  const { accessToken: token } = usePatientAuth();

  const [payments, setPayments] = React.useState<PatientPayment[]>([]);
  const [appointments, setAppointments] = React.useState<PatientAppointment[]>(
    []
  );
  const [isLoading, setIsLoading] = React.useState(true);
  const [payingApptId, setPayingApptId] = React.useState<number | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<string | null>(null);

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

  const handlePayNow = async (appt: PatientAppointment) => {
    if (!token) return;
    setError(null);
    setFeedback(null);
    setPayingApptId(appt.id);
    try {
      const orderRes = await paymentsService.createOrder(appt.id, "INR", token);
      if (orderRes.data.mode === "development_simulated") {
        const completed = await paymentsService.simulateCompleteOrder(
          {
            appointmentId: appt.id,
            orderId: orderRes.data.orderId,
            paymentMethod: "upi_test",
          },
          token
        );
        setPayments((prev) => [completed.data, ...prev]);
        setFeedback(
          `Consultation payment of ${completed.data.currency} ${completed.data.amount} completed for Appointment #${appt.id}.`
        );
      } else {
        setFeedback(
          `Razorpay order ${orderRes.data.orderId} created (${orderRes.data.currency} ${orderRes.data.amount}). Complete verification via Razorpay checkout.`
        );
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to process consultation payment right now."
      );
    } finally {
      setPayingApptId(null);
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
                    leftIcon={<CreditCard className="h-4 w-4" />}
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
    </div>
  );
}
