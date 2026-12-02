import { env } from "@/lib/env";
import { ApiClientError, apiClient } from "@/services/api/client";
import type { ApiResponse, PatientPayment, PatientPaymentStatus } from "@/types";

export interface PaymentOrderResult {
  paymentId: number;
  appointmentId: number;
  orderId: string;
  amount: number;
  amountPaise: number;
  currency: string;
  keyId: string;
  mode: string;
  qrAvailable: boolean;
  qrCodeId: string | null;
  qrImageUrl: string | null;
  qrUnavailableReason: string | null;
}

export interface DoctorEarningsOverview {
  totalEarnings: number;
  pendingAmount: number;
  refundedAmount: number;
  withdrawableBalance: number;
  payoutsSupported: boolean;
  payoutNotice: string;
  currency: string;
  totalSuccessfulPayments: number;
  pendingPaymentsCount: number;
  recentPayments: PatientPayment[];
}

interface BackendPaymentOrderDto {
  payment_id: number;
  appointment_id: number;
  order_id: string;
  amount: string | number;
  amount_paise: number;
  currency: string;
  key_id: string;
  mode: string;
  qr_available?: boolean;
  qr_code_id?: string | null;
  qr_image_url?: string | null;
  qr_unavailable_reason?: string | null;
}

interface BackendPaymentDto {
  id: number;
  appointment_id: number;
  patient_id: number;
  doctor_id: number;
  amount: string | number;
  currency: string;
  gateway: string;
  gateway_order_id?: string | null;
  gateway_payment_id?: string | null;
  status: PatientPaymentStatus;
  payment_method?: string | null;
  paid_at?: string | null;
  created_at: string;
  updated_at: string;
}

interface BackendEarningsDto {
  total_earnings: string | number;
  pending_amount?: string | number;
  refunded_amount?: string | number;
  withdrawable_balance?: string | number;
  payouts_supported?: boolean;
  payout_notice?: string;
  currency: string;
  total_successful_payments: number;
  pending_payments_count: number;
  recent_payments: BackendPaymentDto[];
}

function mapPayment(raw: BackendPaymentDto): PatientPayment {
  return {
    id: raw.id,
    appointmentId: raw.appointment_id,
    patientId: raw.patient_id,
    doctorId: raw.doctor_id,
    amount: Number(raw.amount) || 0,
    currency: raw.currency || "INR",
    gateway: raw.gateway || "razorpay",
    gatewayOrderId: raw.gateway_order_id ?? null,
    gatewayPaymentId: raw.gateway_payment_id ?? null,
    status: raw.status,
    paymentMethod: raw.payment_method ?? null,
    paidAt: raw.paid_at ?? null,
    createdAt: raw.created_at,
    updatedAt: raw.updated_at,
  };
}

function requireToken(token?: string | null): string {
  if (!token) {
    throw new ApiClientError(
      {
        message: "Authentication credentials were not provided.",
        code: "UNAUTHORIZED",
        statusCode: 401,
      },
      401
    );
  }
  return token;
}

const MOCK_PAYMENTS_KEY = "healbytes_mock_payments_v1";

function readMockPayments(): PatientPayment[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(MOCK_PAYMENTS_KEY);
    if (raw) return JSON.parse(raw) as PatientPayment[];
  } catch {
    // ignore
  }
  const seeded: PatientPayment[] = [
    {
      id: 1,
      appointmentId: 101,
      patientId: 2,
      doctorId: 1,
      amount: 800,
      currency: "INR",
      gateway: "razorpay",
      gatewayOrderId: "order_demo_101",
      gatewayPaymentId: "pay_demo_101",
      status: "SUCCESS",
      paymentMethod: "upi",
      paidAt: new Date(Date.now() - 2 * 86400_000).toISOString(),
      createdAt: new Date(Date.now() - 2 * 86400_000).toISOString(),
      updatedAt: new Date(Date.now() - 2 * 86400_000).toISOString(),
    },
  ];
  try {
    window.localStorage.setItem(MOCK_PAYMENTS_KEY, JSON.stringify(seeded));
  } catch {
    // ignore
  }
  return seeded;
}

export const paymentsService = {
  async createOrder(
    appointmentId: number,
    currency = "INR",
    token?: string | null
  ): Promise<ApiResponse<PaymentOrderResult>> {
    if (env.useMockAuth) {
      return {
        success: true,
        data: {
          paymentId: Date.now(),
          appointmentId,
          orderId: `order_mock_${Date.now()}`,
          amount: 800,
          amountPaise: 80000,
          currency,
          keyId: "rzp_test_mock",
          mode: "development_simulated",
          qrAvailable: false,
          qrCodeId: null,
          qrImageUrl: null,
          qrUnavailableReason: "Mock mode active.",
        },
      };
    }
    const activeToken = requireToken(token);
    const raw = await apiClient.post<BackendPaymentOrderDto>(
      "/payments/create-order",
      { appointment_id: appointmentId, currency },
      { token: activeToken }
    );
    return {
      success: true,
      data: {
        paymentId: raw.payment_id,
        appointmentId: raw.appointment_id,
        orderId: raw.order_id,
        amount: Number(raw.amount) || 0,
        amountPaise: raw.amount_paise,
        currency: raw.currency,
        keyId: raw.key_id,
        mode: raw.mode,
        qrAvailable: Boolean(raw.qr_available),
        qrCodeId: raw.qr_code_id ?? null,
        qrImageUrl: raw.qr_image_url ?? null,
        qrUnavailableReason: raw.qr_unavailable_reason ?? null,
      },
    };
  },

  async getPaymentStatus(
    paymentId: number,
    token?: string | null
  ): Promise<ApiResponse<PatientPayment>> {
    if (env.useMockAuth) {
      const found = readMockPayments().find((p) => p.id === paymentId);
      if (!found) {
        throw new ApiClientError(
          { message: "Payment not found.", statusCode: 404 },
          404
        );
      }
      return { success: true, data: found };
    }
    const activeToken = requireToken(token);
    const raw = await apiClient.get<BackendPaymentDto>(
      `/payments/${encodeURIComponent(String(paymentId))}`,
      { token: activeToken }
    );
    return { success: true, data: mapPayment(raw) };
  },

  async simulateCompleteOrder(
    payload: {
      appointmentId: number;
      orderId: string;
      paymentMethod?: string;
    },
    token?: string | null
  ): Promise<ApiResponse<PatientPayment>> {
    if (env.useMockAuth) {
      const now = new Date().toISOString();
      const created: PatientPayment = {
        id: Date.now(),
        appointmentId: payload.appointmentId,
        patientId: 2,
        doctorId: 1,
        amount: 800,
        currency: "INR",
        gateway: "razorpay",
        gatewayOrderId: payload.orderId,
        gatewayPaymentId: `pay_mock_${Date.now()}`,
        status: "SUCCESS",
        paymentMethod: payload.paymentMethod ?? "upi_test",
        paidAt: now,
        createdAt: now,
        updatedAt: now,
      };
      if (typeof window !== "undefined") {
        const list = readMockPayments();
        window.localStorage.setItem(
          MOCK_PAYMENTS_KEY,
          JSON.stringify([created, ...list])
        );
      }
      return { success: true, data: created };
    }
    const activeToken = requireToken(token);
    const raw = await apiClient.post<BackendPaymentDto>(
      "/payments/simulate-complete",
      {
        appointment_id: payload.appointmentId,
        razorpay_order_id: payload.orderId,
        payment_method: payload.paymentMethod ?? "upi_test",
      },
      { token: activeToken }
    );
    return { success: true, data: mapPayment(raw) };
  },

  async verifyPayment(
    payload: {
      appointmentId: number;
      orderId: string;
      paymentId: string;
      signature: string;
      paymentMethod?: string;
    },
    token?: string | null
  ): Promise<ApiResponse<PatientPayment>> {
    const activeToken = requireToken(token);
    const raw = await apiClient.post<BackendPaymentDto>(
      "/payments/verify",
      {
        appointment_id: payload.appointmentId,
        razorpay_order_id: payload.orderId,
        razorpay_payment_id: payload.paymentId,
        razorpay_signature: payload.signature,
        payment_method: payload.paymentMethod,
      },
      { token: activeToken }
    );
    return { success: true, data: mapPayment(raw) };
  },

  async listMyPayments(
    token?: string | null
  ): Promise<ApiResponse<PatientPayment[]>> {
    if (env.useMockAuth) {
      return { success: true, data: readMockPayments() };
    }
    const activeToken = requireToken(token);
    const raw = await apiClient.get<BackendPaymentDto[]>("/payments/my", {
      token: activeToken,
    });
    return { success: true, data: (raw ?? []).map(mapPayment) };
  },

  async listDoctorPayments(
    token?: string | null
  ): Promise<ApiResponse<PatientPayment[]>> {
    if (env.useMockAuth) {
      return { success: true, data: readMockPayments() };
    }
    const activeToken = requireToken(token);
    const raw = await apiClient.get<BackendPaymentDto[]>(
      "/doctors/me/payments",
      { token: activeToken }
    );
    return { success: true, data: (raw ?? []).map(mapPayment) };
  },

  async getDoctorEarnings(
    token?: string | null
  ): Promise<ApiResponse<DoctorEarningsOverview>> {
    if (env.useMockAuth) {
      const recent = readMockPayments();
      const total = recent
        .filter((p) => p.status === "SUCCESS")
        .reduce((sum, p) => sum + p.amount, 0);
      return {
        success: true,
        data: {
          totalEarnings: total,
          pendingAmount: 0,
          refundedAmount: 0,
          withdrawableBalance: 0,
          payoutsSupported: false,
          payoutNotice:
            "Earnings summary reflects consultation payments. Automated payouts are not enabled in test mode.",
          currency: "INR",
          totalSuccessfulPayments: recent.filter((p) => p.status === "SUCCESS").length,
          pendingPaymentsCount: 0,
          recentPayments: recent,
        },
      };
    }
    const activeToken = requireToken(token);
    const raw = await apiClient.get<BackendEarningsDto>("/doctors/me/earnings", {
      token: activeToken,
    });
    return {
      success: true,
      data: {
        totalEarnings: Number(raw.total_earnings) || 0,
        pendingAmount: Number(raw.pending_amount) || 0,
        refundedAmount: Number(raw.refunded_amount) || 0,
        withdrawableBalance: Number(raw.withdrawable_balance) || 0,
        payoutsSupported: Boolean(raw.payouts_supported),
        payoutNotice:
          raw.payout_notice ||
          "Earnings summary reflects verified consultation payments.",
        currency: raw.currency || "INR",
        totalSuccessfulPayments: raw.total_successful_payments ?? 0,
        pendingPaymentsCount: raw.pending_payments_count ?? 0,
        recentPayments: (raw.recent_payments ?? []).map(mapPayment),
      },
    };
  },
};
