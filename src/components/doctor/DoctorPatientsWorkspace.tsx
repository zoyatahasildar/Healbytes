"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Eye,
  Loader2,
  RefreshCw,
  Search,
  Users,
} from "lucide-react";
import { DOCTOR_ROUTES } from "@/constants";
import { useAuth } from "@/hooks";
import { filterAndSortDoctorPatients } from "@/lib/doctor-patients.validators";
import { env } from "@/lib/env";
import { formatDateOnly } from "@/lib/formatters";
import { doctorPatientsService } from "@/services";
import type {
  DoctorPatientRecord,
  PatientDirectoryFilter,
  PatientDirectorySort,
  PatientStatus,
  SelectOption,
} from "@/types";
import { PageHeader } from "@/components/layout";
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  DataTable,
  Input,
  Select,
  type BadgeVariant,
  type DataTableColumn,
} from "@/components/ui";
import { PatientDetailsModal } from "./patients/PatientDetailsModal";

const FILTER_OPTIONS: SelectOption<PatientDirectoryFilter>[] = [
  { label: "All Patients", value: "all" },
  { label: "Active Care", value: "active" },
  { label: "Follow-up", value: "follow_up" },
  { label: "With Medical Records", value: "with_records" },
  { label: "With Upcoming Appointment", value: "with_upcoming" },
];

const SORT_OPTIONS: SelectOption<PatientDirectorySort>[] = [
  { label: "Name (A–Z)", value: "name_asc" },
  { label: "Name (Z–A)", value: "name_desc" },
  { label: "Most Recent Appointment", value: "recent_visit_desc" },
  { label: "Next Upcoming Appointment", value: "next_appointment_asc" },
];

const STATUS_BADGE_MAP: Record<
  PatientStatus,
  { label: string; variant: BadgeVariant }
> = {
  active: { label: "Active Care", variant: "teal" },
  follow_up: { label: "Follow-up", variant: "primary" },
  inactive: { label: "Inactive", variant: "neutral" },
};

function renderContactSummary(patient: DoctorPatientRecord): string {
  if (!patient.contact?.isContactAuthorized) {
    return "Restricted";
  }
  return (
    patient.contact.phoneNumber ||
    patient.contact.email ||
    "Not provided"
  );
}

function renderDemographicsSummary(patient: DoctorPatientRecord): string {
  const parts: string[] = [];
  if (patient.age !== undefined) {
    parts.push(`${patient.age} yrs`);
  } else if (patient.dateOfBirth) {
    parts.push(`DOB ${formatDateOnly(patient.dateOfBirth)}`);
  }
  if (patient.gender) {
    parts.push(patient.gender);
  }
  return parts.length > 0 ? parts.join(" • ") : "Not provided";
}

export function DoctorPatientsWorkspace() {
  const { token } = useAuth();

  const [patients, setPatients] = React.useState<DoctorPatientRecord[]>([]);
  const [totalCount, setTotalCount] = React.useState<number | null>(null);
  const [isInitialLoading, setIsInitialLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);

  const [searchQuery, setSearchQuery] = React.useState("");
  const [filterBy, setFilterBy] =
    React.useState<PatientDirectoryFilter>("all");
  const [sortBy, setSortBy] = React.useState<PatientDirectorySort>("name_asc");
  const [selectedPatientId, setSelectedPatientId] = React.useState<
    string | null
  >(null);

  React.useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active || typeof window === "undefined") return;
      const initialSearch = new URLSearchParams(window.location.search).get("search");
      if (initialSearch) {
        setSearchQuery(initialSearch);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const reloadPatients = React.useCallback(async () => {
    setIsInitialLoading(true);
    setLoadError(null);

    try {
      const response = await doctorPatientsService.listPatients(
        undefined,
        token ?? undefined
      );
      setPatients(response.data.items);
      setTotalCount(response.data.total);
    } catch (error) {
      setPatients([]);
      setTotalCount(null);
      setLoadError(
        error instanceof Error
          ? error.message
          : "Unable to load patient directory."
      );
    } finally {
      setIsInitialLoading(false);
    }
  }, [token]);

  React.useEffect(() => {
    let active = true;

    async function hydratePatients() {
      try {
        const response = await doctorPatientsService.listPatients(
          undefined,
          token ?? undefined
        );
        if (!active) return;
        setPatients(response.data.items);
        setTotalCount(response.data.total);
        setLoadError(null);
      } catch (error) {
        if (!active) return;
        setPatients([]);
        setTotalCount(null);
        setLoadError(
          error instanceof Error
            ? error.message
            : "Unable to load patient directory."
        );
      } finally {
        if (active) setIsInitialLoading(false);
      }
    }

    hydratePatients();

    return () => {
      active = false;
    };
  }, [token]);

  const displayedPatients = React.useMemo(
    () =>
      filterAndSortDoctorPatients(patients, {
        search: searchQuery,
        filter: filterBy,
        sort: sortBy,
      }),
    [filterBy, patients, searchQuery, sortBy]
  );

  const columns: DataTableColumn<DoctorPatientRecord>[] = [
    {
      key: "patient",
      header: "Patient",
      render: (row) => (
        <div className="flex items-center gap-2.5">
          <Avatar name={row.fullName} size="sm" />
          <div className="min-w-0">
            <p className="font-medium text-slate-900">{row.fullName}</p>
            <p className="font-mono text-xs text-slate-500">
              {row.patientCode || row.id}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: "demographics",
      header: "Age / Gender",
      render: (row) => (
        <span className="text-xs text-slate-700">
          {renderDemographicsSummary(row)}
        </span>
      ),
    },
    {
      key: "contact",
      header: "Contact",
      render: (row) => (
        <span
          className={
            row.contact?.isContactAuthorized
              ? "text-xs text-slate-700"
              : "text-xs text-slate-400"
          }
        >
          {renderContactSummary(row)}
        </span>
      ),
    },
    {
      key: "lastVisitAt",
      header: "Last Appointment",
      render: (row) => (
        <span className="text-xs text-slate-700">
          {row.lastVisitAt ? formatDateOnly(row.lastVisitAt) : "None"}
        </span>
      ),
    },
    {
      key: "nextAppointmentAt",
      header: "Next Appointment",
      render: (row) => (
        <span className="text-xs text-slate-700">
          {row.nextAppointmentAt
            ? formatDateOnly(row.nextAppointmentAt)
            : "None scheduled"}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status / Records",
      render: (row) => {
        const badge = row.status ? STATUS_BADGE_MAP[row.status] : null;
        return (
          <div className="flex min-w-[190px] flex-wrap items-center gap-1.5">
            {badge ? (
              <Badge variant={badge.variant} dot>
                {badge.label}
              </Badge>
            ) : (
              <Badge variant="neutral">Status unavailable</Badge>
            )}
            <Badge variant="neutral">
              {row.medicalRecords.length}{" "}
              {row.medicalRecords.length === 1 ? "record" : "records"}
            </Badge>
          </div>
        );
      },
    },
    {
      key: "actions",
      header: "Action",
      render: (row) => (
        <Button
          type="button"
          variant="outline"
          size="sm"
          leftIcon={<Eye className="h-3.5 w-3.5" />}
          onClick={() => setSelectedPatientId(row.id)}
        >
          View Details
        </Button>
      ),
    },
  ];

  if (isInitialLoading) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Patients"
          description="Access your authorized patient roster and medical records."
        />
        <Card className="flex flex-col items-center justify-center gap-3 py-14 text-center">
          <Loader2
            className="h-6 w-6 animate-spin text-sky-600"
            aria-hidden="true"
          />
          <p className="text-sm font-medium text-slate-700">
            Loading authorized patient directory...
          </p>
        </Card>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Patients"
          description="Access your authorized patient roster and medical records."
        />
        <Alert variant="error" title="Could not load patient directory">
          <div className="space-y-3">
            <p>{loadError}</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={reloadPatients}
            >
              Retry
            </Button>
          </div>
        </Alert>
      </div>
    );
  }

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    filterBy !== "all" ||
    sortBy !== "name_asc";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Patients"
        description="View authorized patient profiles, appointment history, and categorized medical records."
        actions={
          <>
            {totalCount !== null && (
              <Badge variant="teal">
                {totalCount} {totalCount === 1 ? "Patient" : "Patients"}
              </Badge>
            )}
            <Link
              href={DOCTOR_ROUTES.dashboard}
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to Dashboard
            </Link>
          </>
        }
      />

      {env.useMockAuth && (
        <Alert variant="info" title="Synthetic Patient Records (Mock Mode)">
          Showing doctor-scoped synthetic patient records via{" "}
          <code className="rounded bg-sky-100/80 px-1 py-0.5 font-mono text-xs">
            doctorPatientsService
          </code>
          . Records are isolated per authenticated doctor account until Member
          3&apos;s Patient &amp; Document Storage APIs are connected.
        </Alert>
      )}

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Patient Directory</CardTitle>
            <CardDescription>
              Search by patient name or ID, filter by care status, and inspect
              authorized medical documents.
            </CardDescription>
          </div>
          {hasActiveFilters && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setSearchQuery("");
                setFilterBy("all");
                setSortBy("name_asc");
              }}
            >
              Clear Filters
            </Button>
          )}
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="grid gap-3 md:grid-cols-12">
            <Input
              placeholder="Search by patient name or ID (e.g., HB-PT-1001)..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              leftAddon={<Search className="h-4 w-4" />}
              wrapperClassName="md:col-span-6"
              aria-label="Search patients by name or identifier"
            />

            <Select
              aria-label="Filter patients"
              value={filterBy}
              options={FILTER_OPTIONS}
              onChange={(e) =>
                setFilterBy(e.target.value as PatientDirectoryFilter)
              }
              wrapperClassName="md:col-span-3"
            />

            <Select
              aria-label="Sort patients"
              value={sortBy}
              options={SORT_OPTIONS}
              onChange={(e) =>
                setSortBy(e.target.value as PatientDirectorySort)
              }
              wrapperClassName="md:col-span-3"
            />
          </div>

          {patients.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-10 text-center">
              <Users
                className="mx-auto h-6 w-6 text-slate-400"
                aria-hidden="true"
              />
              <p className="mt-2 text-sm font-semibold text-slate-900">
                No patients assigned yet
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Authorized patients associated with your clinical practice will
                appear here.
              </p>
            </div>
          ) : (
            <>
              <div className="hidden md:block">
                <DataTable
                  columns={columns}
                  data={displayedPatients}
                  keyExtractor={(item) => item.id}
                  emptyTitle="No matching patients"
                  emptyDescription="Adjust your search query or directory filters."
                />
              </div>

              <div className="space-y-3 md:hidden">
                {displayedPatients.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-8 text-center">
                    <p className="text-sm font-medium text-slate-900">
                      No matching patients
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Adjust your search query or directory filters.
                    </p>
                  </div>
                ) : (
                  displayedPatients.map((row) => {
                    const badge = row.status
                      ? STATUS_BADGE_MAP[row.status]
                      : null;
                    return (
                      <div
                        key={row.id}
                        className="space-y-3 rounded-xl border border-slate-200 bg-white p-4"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <Avatar name={row.fullName} size="sm" />
                            <div>
                              <p className="text-sm font-semibold text-slate-900">
                                {row.fullName}
                              </p>
                              <p className="font-mono text-xs text-slate-500">
                                {row.patientCode || row.id}
                              </p>
                            </div>
                          </div>
                          {badge && (
                            <Badge variant={badge.variant} dot>
                              {badge.label}
                            </Badge>
                          )}
                        </div>

                        <div className="grid grid-cols-2 gap-2 text-xs text-slate-600">
                          <div>
                            <span className="block text-[11px] text-slate-400">
                              Age / Gender
                            </span>
                            {renderDemographicsSummary(row)}
                          </div>
                          <div>
                            <span className="block text-[11px] text-slate-400">
                              Contact
                            </span>
                            {renderContactSummary(row)}
                          </div>
                          <div>
                            <span className="block text-[11px] text-slate-400">
                              Last Visit
                            </span>
                            {row.lastVisitAt
                              ? formatDateOnly(row.lastVisitAt)
                              : "None"}
                          </div>
                          <div>
                            <span className="block text-[11px] text-slate-400">
                              Next Appointment
                            </span>
                            {row.nextAppointmentAt
                              ? formatDateOnly(row.nextAppointmentAt)
                              : "None scheduled"}
                          </div>
                        </div>

                        <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                          <Badge variant="neutral">
                            {row.medicalRecords.length}{" "}
                            {row.medicalRecords.length === 1
                              ? "record"
                              : "records"}
                          </Badge>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            leftIcon={<Eye className="h-3.5 w-3.5" />}
                            onClick={() => setSelectedPatientId(row.id)}
                          >
                            View Details
                          </Button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {selectedPatientId && (
        <PatientDetailsModal
          key={selectedPatientId}
          patientId={selectedPatientId}
          onClose={() => setSelectedPatientId(null)}
        />
      )}
    </div>
  );
}
