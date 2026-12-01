/**
 * Patient Dashboard backend wire DTOs (snake_case) and frontend domain models (camelCase).
 * Aligned strictly with `origin/backend` FastAPI Pydantic response schemas.
 */

export type PatientConsultationType = "IN_PERSON" | "VIRTUAL";

export type PatientAppointmentStatus =
  | "PENDING"
  | "APPROVED"
  | "IN_PROGRESS"
  | "REJECTED"
  | "RESCHEDULE_REQUESTED"
  | "RESCHEDULED"
  | "CANCELLED"
  | "COMPLETED";

export type PatientPaymentStatus =
  | "PENDING"
  | "SUCCESS"
  | "FAILED"
  | "CANCELLED"
  | "REFUNDED";

/* -------------------------------------------------------------------------- */
/*                                Backend DTOs                                */
/* -------------------------------------------------------------------------- */

export interface BackendAppointmentParticipantDto {
  id: number;
  full_name: string;
  email: string;
  phone: string;
}

export interface BackendPatientAppointmentDto {
  id: number;
  patient_id: number;
  doctor_id: number;
  availability_slot_id?: number | null;
  appointment_date: string;
  start_time: string;
  end_time: string;
  consultation_type: PatientConsultationType;
  status: PatientAppointmentStatus;
  reason_for_visit?: string | null;
  meeting_link?: string | null;
  rejection_reason?: string | null;
  reschedule_requested_date?: string | null;
  reschedule_requested_time?: string | null;
  patient?: BackendAppointmentParticipantDto | null;
  doctor?: BackendAppointmentParticipantDto | null;
  created_at: string;
  updated_at: string;
}

export interface BackendMedicalRecordDto {
  id: number;
  patient_id: number;
  uploaded_by: number;
  appointment_id?: number | null;
  title: string;
  description?: string | null;
  file_url: string;
  file_type: string;
  file_size: number;
  created_at: string;
}

export interface BackendMedicineItemDto {
  name: string;
  dosage: string;
  frequency: string;
  duration: string;
  instructions?: string | null;
}

export interface BackendPrescriptionDoctorInfoDto {
  id: number;
  full_name: string;
  specialization?: string | null;
  qualification?: string | null;
}

export interface BackendPrescriptionDto {
  id: number;
  doctor_id: number;
  patient_id: number;
  appointment_id?: number | null;
  diagnosis: string;
  medicines: BackendMedicineItemDto[];
  dosage_instructions?: string | null;
  duration?: string | null;
  additional_notes?: string | null;
  doctor?: BackendPrescriptionDoctorInfoDto | null;
  created_at: string;
  updated_at: string;
}

export interface BackendNotificationDto {
  id: number;
  user_id: number;
  title: string;
  message: string;
  notification_type: string;
  related_entity_id?: number | null;
  related_entity_type?: string | null;
  is_read: boolean;
  created_at: string;
}

export interface BackendPaymentDto {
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

export interface BackendConversationSummaryDto {
  conversation_id: string;
  other_user_id: number;
  other_user_name: string;
  other_user_role: string;
  appointment_id?: number | null;
  last_message?: string | null;
  last_message_at?: string | null;
  unread_count: number;
}

/* -------------------------------------------------------------------------- */
/*                           Frontend Domain Models                           */
/* -------------------------------------------------------------------------- */

export interface PatientAppointmentParticipant {
  id: number;
  fullName: string;
  email: string;
  phone: string;
}

export interface PatientDashboardAppointment {
  id: number;
  patientId: number;
  doctorId: number;
  availabilitySlotId: number | null;
  appointmentDate: string;
  startTime: string;
  endTime: string;
  consultationType: PatientConsultationType;
  status: PatientAppointmentStatus;
  reasonForVisit: string | null;
  meetingLink: string | null;
  rejectionReason: string | null;
  rescheduleRequestedDate: string | null;
  rescheduleRequestedTime: string | null;
  patient: PatientAppointmentParticipant | null;
  doctor: PatientAppointmentParticipant | null;
  createdAt: string;
  updatedAt: string;
}

export interface PatientDashboardMedicalRecord {
  id: number;
  patientId: number;
  uploadedBy: number;
  appointmentId: number | null;
  title: string;
  description: string | null;
  fileUrl: string;
  fileType: string;
  fileSize: number;
  createdAt: string;
}

export interface PatientPrescriptionMedicine {
  name: string;
  dosage: string;
  frequency: string;
  duration: string;
  instructions: string | null;
}

export interface PatientPrescriptionDoctorInfo {
  id: number;
  fullName: string;
  specialization: string | null;
  qualification: string | null;
}

export interface PatientDashboardPrescription {
  id: number;
  doctorId: number;
  patientId: number;
  appointmentId: number | null;
  diagnosis: string;
  medicines: PatientPrescriptionMedicine[];
  dosageInstructions: string | null;
  duration: string | null;
  additionalNotes: string | null;
  doctor: PatientPrescriptionDoctorInfo | null;
  createdAt: string;
  updatedAt: string;
}

export interface PatientNotification {
  id: number;
  userId: number;
  title: string;
  message: string;
  notificationType: string;
  relatedEntityId: number | null;
  relatedEntityType: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface PatientPayment {
  id: number;
  appointmentId: number;
  patientId: number;
  doctorId: number;
  amount: number;
  currency: string;
  gateway: string;
  gatewayOrderId: string | null;
  gatewayPaymentId: string | null;
  status: PatientPaymentStatus;
  paymentMethod: string | null;
  paidAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PatientConversationPreview {
  conversationId: string;
  otherUserId: number;
  otherUserName: string;
  otherUserRole: string;
  appointmentId: number | null;
  lastMessage: string | null;
  lastMessageAt: string | null;
  unreadCount: number;
}

/* -------------------------------------------------------------------------- */
/*                     Dashboard Snapshot & Section Results                   */
/* -------------------------------------------------------------------------- */

export type PatientDashboardSectionKey =
  | "appointments"
  | "medicalRecords"
  | "prescriptions"
  | "notifications"
  | "payments"
  | "conversations";

export interface PatientDashboardSectionError {
  message: string;
  statusCode?: number;
  code?: string;
}

export type PatientDashboardSectionResult<T> =
  | {
      status: "fulfilled";
      data: T;
      error: null;
    }
  | {
      status: "rejected";
      data: null;
      error: PatientDashboardSectionError;
    };

export interface PatientDashboardSnapshot {
  appointments: PatientDashboardSectionResult<PatientDashboardAppointment[]>;
  medicalRecords: PatientDashboardSectionResult<PatientDashboardMedicalRecord[]>;
  prescriptions: PatientDashboardSectionResult<PatientDashboardPrescription[]>;
  notifications: PatientDashboardSectionResult<PatientNotification[]>;
  payments: PatientDashboardSectionResult<PatientPayment[]>;
  conversations: PatientDashboardSectionResult<PatientConversationPreview[]>;
  fetchedAt: string;
}
