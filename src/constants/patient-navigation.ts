import {
  Bell,
  CalendarCheck,
  CreditCard,
  FileText,
  FolderHeart,
  LayoutDashboard,
  MessageSquare,
  Settings,
  Stethoscope,
  UserCircle,
} from "lucide-react";
import type { NavItem } from "@/types";
import { PATIENT_ROUTES } from "./patient-routes";

export interface PatientNavItem extends NavItem {
  disabled?: boolean;
  comingSoon?: boolean;
}

export interface PatientNavGroup {
  title: string;
  items: PatientNavItem[];
}

export interface PatientPageMeta {
  title: string;
  subtitle: string;
  implemented: boolean;
}

export const PATIENT_NAV_GROUPS: PatientNavGroup[] = [
  {
    title: "Overview",
    items: [
      {
        label: "Dashboard",
        href: PATIENT_ROUTES.dashboard,
        icon: LayoutDashboard,
        description: "Upcoming appointments, care summary, and recent activity",
      },
      {
        label: "Find Doctors",
        href: PATIENT_ROUTES.doctors,
        icon: Stethoscope,
        description: "Browse verified specialists and available consultation slots",
        disabled: false,
        comingSoon: false,
      },
      {
        label: "Appointments",
        href: PATIENT_ROUTES.appointments,
        icon: CalendarCheck,
        description: "Track upcoming bookings, reschedules, and visit history",
      },
    ],
  },
  {
    title: "Care & Records",
    items: [
      {
        label: "Medical Records",
        href: PATIENT_ROUTES.records,
        icon: FolderHeart,
        description: "Lab reports, imaging documents, and uploaded health files",
        disabled: false,
        comingSoon: false,
      },
      {
        label: "Prescriptions",
        href: PATIENT_ROUTES.prescriptions,
        icon: FileText,
        description: "Digital prescriptions, dosage plans, and doctor notes",
        disabled: false,
        comingSoon: false,
      },
      {
        label: "Messages",
        href: PATIENT_ROUTES.messages,
        icon: MessageSquare,
        description: "Secure conversations with your doctors",
        disabled: false,
        comingSoon: false,
      },
      {
        label: "Notifications",
        href: PATIENT_ROUTES.notifications,
        icon: Bell,
        description: "Appointment updates, prescriptions, and billing alerts",
        disabled: false,
        comingSoon: false,
      },
    ],
  },
  {
    title: "Billing & Account",
    items: [
      {
        label: "Payments",
        href: PATIENT_ROUTES.payments,
        icon: CreditCard,
        description: "Consultation payments, transaction statuses, and receipts",
        disabled: false,
        comingSoon: false,
      },
      {
        label: "Profile",
        href: PATIENT_ROUTES.profile,
        icon: UserCircle,
        description: "Personal details, blood group, and emergency contact",
      },
      {
        label: "Account Settings",
        href: PATIENT_ROUTES.settings,
        icon: Settings,
        description: "Password security and portal session controls",
        disabled: false,
        comingSoon: false,
      },
    ],
  },
];

export const PATIENT_PAGE_META: Record<string, PatientPageMeta> = {
  [PATIENT_ROUTES.dashboard]: {
    title: "Patient Dashboard",
    subtitle:
      "Track upcoming consultations, medical records, prescriptions, and care updates.",
    implemented: true,
  },
  [PATIENT_ROUTES.doctors]: {
    title: "Find Doctors",
    subtitle:
      "Search specialists, review consultation fees, and check open slots.",
    implemented: true,
  },
  [PATIENT_ROUTES.appointments]: {
    title: "Appointments",
    subtitle:
      "Manage scheduled consultations, approvals, and visit history.",
    implemented: true,
  },
  [PATIENT_ROUTES.records]: {
    title: "Medical Records",
    subtitle:
      "Upload and review test results, clinical documents, and diagnostic files.",
    implemented: true,
  },
  [PATIENT_ROUTES.prescriptions]: {
    title: "Prescriptions",
    subtitle:
      "View issued medications, dosage guidance, and downloadable PDF summaries.",
    implemented: true,
  },
  [PATIENT_ROUTES.messages]: {
    title: "Messages",
    subtitle:
      "Communicate directly with your care team regarding consultations.",
    implemented: true,
  },
  [PATIENT_ROUTES.notifications]: {
    title: "Notifications",
    subtitle:
      "Review alerts for appointments, prescriptions, records, and payments.",
    implemented: true,
  },
  [PATIENT_ROUTES.payments]: {
    title: "Payments",
    subtitle:
      "Complete pending consultation fees and review payment receipts.",
    implemented: true,
  },
  [PATIENT_ROUTES.profile]: {
    title: "Patient Profile",
    subtitle:
      "Manage personal health information, address, and emergency contacts.",
    implemented: true,
  },
  [PATIENT_ROUTES.settings]: {
    title: "Account Settings",
    subtitle:
      "Manage password security and active Patient Portal session settings.",
    implemented: true,
  },
};

export const PATIENT_DEFAULT_PAGE_META: PatientPageMeta = {
  title: "Patient Portal",
  subtitle: "HealBytes patient workspace",
  implemented: true,
};
