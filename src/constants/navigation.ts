import {
  Bell,
  CalendarCheck,
  Clock,
  FileText,
  LayoutDashboard,
  MessageSquare,
  Settings,
  Stethoscope,
  UserCircle,
  Users,
  Wallet,
} from "lucide-react";
import type { NavGroup } from "@/types";
import { DOCTOR_ROUTES } from "./routes";

export const DOCTOR_NAV_GROUPS: NavGroup[] = [
  {
    title: "Overview",
    items: [
      {
        label: "Dashboard",
        href: DOCTOR_ROUTES.dashboard,
        icon: LayoutDashboard,
        description: "Daily overview, appointments, and clinical activity",
      },
      {
        label: "Appointments",
        href: DOCTOR_ROUTES.appointments,
        icon: CalendarCheck,
        description: "Manage upcoming and past patient bookings",
      },
      {
        label: "Consultations",
        href: DOCTOR_ROUTES.consultations,
        icon: Stethoscope,
        description: "Active video and in-person consultation workspace",
      },
    ],
  },
  {
    title: "Clinical Practice",
    items: [
      {
        label: "Patients",
        href: DOCTOR_ROUTES.patients,
        icon: Users,
        description: "Patient directory, visit history, and records",
      },
      {
        label: "Prescriptions",
        href: DOCTOR_ROUTES.prescriptions,
        icon: FileText,
        description: "Create, review, and issue e-prescriptions",
      },
      {
        label: "Messages",
        href: DOCTOR_ROUTES.messages,
        icon: MessageSquare,
        description: "Secure doctor-patient messaging inbox",
      },
    ],
  },
  {
    title: "Schedule & Account",
    items: [
      {
        label: "Availability",
        href: DOCTOR_ROUTES.availability,
        icon: Clock,
        description: "Configure weekly clinic hours and time slots",
      },
      {
        label: "Earnings",
        href: DOCTOR_ROUTES.earnings,
        icon: Wallet,
        description: "Consultation payouts and billing summaries",
      },
      {
        label: "Notifications",
        href: DOCTOR_ROUTES.notifications,
        icon: Bell,
        description: "Appointment alerts and system updates",
      },
      {
        label: "Profile",
        href: DOCTOR_ROUTES.profile,
        icon: UserCircle,
        description: "Doctor credentials, specialty, and practice settings",
      },
      {
        label: "Account Settings",
        href: DOCTOR_ROUTES.settings,
        icon: Settings,
        description: "Password security and portal session preferences",
      },
    ],
  },
];

export const DOCTOR_PAGE_META: Record<
  string,
  { title: string; subtitle: string }
> = {
  [DOCTOR_ROUTES.dashboard]: {
    title: "Doctor Dashboard",
    subtitle: "Monitor today's schedule, consultations, and practice updates.",
  },
  [DOCTOR_ROUTES.appointments]: {
    title: "Appointments",
    subtitle: "Review scheduled visits, confirmations, and appointment requests.",
  },
  [DOCTOR_ROUTES.consultations]: {
    title: "Consultations",
    subtitle: "Conduct patient consultations and record clinical notes.",
  },
  [DOCTOR_ROUTES.patients]: {
    title: "Patients",
    subtitle: "Access your patient roster and longitudinal care records.",
  },
  [DOCTOR_ROUTES.prescriptions]: {
    title: "Prescriptions",
    subtitle: "Manage issued medications and digital prescription templates.",
  },
  [DOCTOR_ROUTES.messages]: {
    title: "Messages",
    subtitle: "Communicate securely with patients regarding follow-up care.",
  },
  [DOCTOR_ROUTES.availability]: {
    title: "Availability",
    subtitle: "Set consultation hours, slot durations, and leave dates.",
  },
  [DOCTOR_ROUTES.earnings]: {
    title: "Earnings",
    subtitle: "Track consultation revenue, settlements, and payout history.",
  },
  [DOCTOR_ROUTES.notifications]: {
    title: "Notifications",
    subtitle: "Stay updated on new bookings, cancellations, and messages.",
  },
  [DOCTOR_ROUTES.profile]: {
    title: "Doctor Profile",
    subtitle: "Update your clinical bio, medical credentials, and fees.",
  },
  [DOCTOR_ROUTES.settings]: {
    title: "Account Settings",
    subtitle: "Manage password security and active portal session settings.",
  },
};
