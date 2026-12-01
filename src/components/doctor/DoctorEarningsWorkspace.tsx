"use client";

import * as React from "react";
import {
  Clock,
  CreditCard,
  IndianRupee,
  Loader2,
  RefreshCw,
  ShieldAlert,
  TrendingUp,
} from "lucide-react";
import { useAuth } from "@/hooks";
import { formatDateTime } from "@/lib/formatters";
import {
  paymentsService,
  type DoctorEarningsOverview,
} from "@/services/payments/payments.service";
import type { PatientPayment } from "@/types";
import { PageHeader } from "@/components/layout";
import { ClinicalBreakdownCard } from "@/components/shared/ClinicalChartCard";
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
import { StatCard } from "./StatCard";

function getPaymentBadgeVariant(
  status: PatientPayment["status"]
): "success" | "warning" | "danger" | "neutral" {
  switch (status) {
    case "SUCCESS":
      return "success";
    case "PENDING":
      return "warning";
    case "FAILED":
      return "danger";
    default:
      return "neutral";
  }
}

export function DoctorEarningsWorkspace() {
  const { token } = useAuth();
  const [summary, setSummary] = React.useState<DoctorEarningsOverview | null>(
    null
  );
  const [payments, setPayments] = React.useState<PatientPayment[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const loadEarnings = React.useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [summaryRes, listRes] = await Promise.all([
        paymentsService.getDoctorEarnings(token),
        paymentsService.listDoctorPayments(token),
      ]);
      setSummary(summaryRes.data);
      setPayments(listRes.data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load doctor earnings summary."
      );
    } finally {
      setIsLoading(false);
    }
  }, [token]);

  React.useEffect(() => {
    let active = true;
    async function hydrate() {
      try {
        const [summaryRes, listRes] = await Promise.all([
          paymentsService.getDoctorEarnings(token),
          paymentsService.listDoctorPayments(token),
        ]);
        if (!active) return;
        setSummary(summaryRes.data);
        setPayments(listRes.data);
        setError(null);
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load doctor earnings summary."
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

  const currency = summary?.currency ?? "INR";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Earnings & Transactions"
        description="Track consultation payment receipts, pending settlements, and verified earnings ledger."
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isLoading}
            onClick={() => void loadEarnings()}
            leftIcon={<RefreshCw className="h-4 w-4" />}
          >
            Refresh
          </Button>
        }
      />

      {error && (
        <Alert variant="error" title="Unable to load earnings">
          {error}
        </Alert>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Verified Gross Earnings"
          value={`${currency} ${(summary?.totalEarnings ?? 0).toLocaleString()}`}
          icon={TrendingUp}
          accent="teal"
        />
        <StatCard
          label="Pending Payments"
          value={`${currency} ${(summary?.pendingAmount ?? 0).toLocaleString()}`}
          icon={Clock}
          accent="blue"
        />
        <StatCard
          label="Successful Payments"
          value={summary?.totalSuccessfulPayments ?? 0}
          icon={CreditCard}
          accent="blue"
        />
        <StatCard
          label="Withdrawable Balance"
          value={`${currency} ${(summary?.withdrawableBalance ?? 0).toLocaleString()}`}
          icon={IndianRupee}
          accent="teal"
        />
      </div>

      {summary && (
        <Alert variant="info" title="Settlement & Payout Status">
          <span className="inline-flex items-start gap-2">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{summary.payoutNotice}</span>
          </span>
        </Alert>
      )}

      <ClinicalBreakdownCard
        title="Payment Status Breakdown"
        description="Distribution of recorded patient consultation transactions by settlement state."
        totalLabel="Recorded Transactions"
        totalValue={payments.length}
        badge={<Badge variant="teal" dot>Ledger Overview</Badge>}
        items={[
          {
            label: "Successful",
            value: payments.filter((p) => p.status === "SUCCESS").length,
            tone: "teal",
            sublabel: "Verified receipts",
          },
          {
            label: "Pending",
            value: payments.filter((p) => p.status === "PENDING").length,
            tone: "amber",
            sublabel: "Awaiting completion",
          },
          {
            label: "Failed",
            value: payments.filter((p) => p.status === "FAILED").length,
            tone: "rose",
            sublabel: "Declined or timed out",
          },
          {
            label: "Refunded",
            value: payments.filter((p) => p.status === "REFUNDED").length,
            tone: "slate",
            sublabel: "Reversed transactions",
          },
        ]}
      />

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Consultation Payment History</CardTitle>
            <CardDescription>
              All recorded patient transactions for your appointments
            </CardDescription>
          </div>
          <Badge variant="neutral">{payments.length} transactions</Badge>
        </CardHeader>

        <CardContent>
          {isLoading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-sky-600" />
              Loading transactions...
            </div>
          ) : payments.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-6 py-12 text-center">
              <CreditCard className="mx-auto h-6 w-6 text-slate-400" />
              <p className="mt-2 text-sm font-medium text-slate-800">
                No payment transactions yet
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Patient payments for approved consultations appear here with
                real-time settlement status.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <th className="py-3 pr-4">Payment</th>
                    <th className="py-3 pr-4">Appointment</th>
                    <th className="py-3 pr-4">Method</th>
                    <th className="py-3 pr-4">Amount</th>
                    <th className="py-3 pr-4">Status</th>
                    <th className="py-3">Recorded At</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {payments.map((payment) => (
                    <tr key={payment.id} className="hover:bg-slate-50/60">
                      <td className="py-3.5 pr-4 font-mono text-xs text-slate-700">
                        #{payment.id}
                        {payment.gatewayPaymentId && (
                          <span className="block text-[11px] text-slate-400">
                            {payment.gatewayPaymentId}
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 pr-4 font-medium text-slate-900">
                        Appt #{payment.appointmentId}
                      </td>
                      <td className="py-3.5 pr-4 uppercase text-xs text-slate-600">
                        {payment.paymentMethod || payment.gateway}
                      </td>
                      <td className="py-3.5 pr-4 font-semibold text-slate-900">
                        {payment.currency} {payment.amount.toLocaleString()}
                      </td>
                      <td className="py-3.5 pr-4">
                        <Badge variant={getPaymentBadgeVariant(payment.status)} dot>
                          {payment.status}
                        </Badge>
                      </td>
                      <td className="py-3.5 text-xs text-slate-500">
                        {formatDateTime(payment.paidAt || payment.createdAt)}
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
