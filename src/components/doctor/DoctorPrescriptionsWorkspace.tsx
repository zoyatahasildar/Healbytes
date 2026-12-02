"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Edit3,
  Eye,
  FileText,
  Loader2,
  Pill,
  Plus,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { DOCTOR_ROUTES } from "@/constants";
import { useToast } from "@/context";
import { useAuth } from "@/hooks";
import {
  canEditPrescription,
  computePrescriptionMetrics,
  filterAndSortPrescriptions,
} from "@/lib/doctor-prescriptions.validators";
import { env } from "@/lib/env";
import { formatDateOnly } from "@/lib/formatters";
import { doctorPatientsService, doctorPrescriptionsService } from "@/services";
import type {
  DoctorPatientRecord,
  DoctorPrescription,
  PrescriptionFilterStatus,
  PrescriptionSortOrder,
  SelectOption,
} from "@/types";
import { PageHeader } from "@/components/layout";
import {
  Alert,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  DataTable,
  Input,
  Select,
  type DataTableColumn,
} from "@/components/ui";
import { cn } from "@/lib/cn";
import { StatCard } from "./StatCard";
import { PrescriptionDetailsModal } from "./prescriptions/PrescriptionDetailsModal";
import { PrescriptionFormModal } from "./prescriptions/PrescriptionFormModal";
import { PrescriptionStatusBadge } from "./prescriptions/PrescriptionStatusBadge";

const STATUS_TABS: Array<{
  label: string;
  value: PrescriptionFilterStatus;
}> = [
  { label: "All", value: "all" },
  { label: "Draft", value: "draft" },
  { label: "Issued", value: "issued" },
  { label: "Cancelled", value: "cancelled" },
  { label: "Expired", value: "expired" },
];

const SORT_OPTIONS: SelectOption<PrescriptionSortOrder>[] = [
  { label: "Newest First", value: "newest" },
  { label: "Oldest First", value: "oldest" },
];

export function DoctorPrescriptionsWorkspace() {
  const { token } = useAuth();
  const { showToast } = useToast();
  const authToken = token ?? undefined;

  const [prescriptions, setPrescriptions] = React.useState<
    DoctorPrescription[]
  >([]);
  const [patients, setPatients] = React.useState<DoctorPatientRecord[]>([]);

  const [isInitialLoading, setIsInitialLoading] = React.useState(true);
  const [isRefreshing, setIsRefreshing] = React.useState(false);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [patientsError, setPatientsError] = React.useState<string | null>(null);
  const [isLoadingPatients, setIsLoadingPatients] = React.useState(true);

  const [searchQuery, setSearchQuery] = React.useState("");
  const [statusFilter, setStatusFilter] =
    React.useState<PrescriptionFilterStatus>("all");
  const [dateFilter, setDateFilter] = React.useState("");
  const [sortOrder, setSortOrder] =
    React.useState<PrescriptionSortOrder>("newest");

  const [feedbackBanner, setFeedbackBanner] = React.useState<string | null>(
    null
  );

  const [isFormOpen, setIsFormOpen] = React.useState(false);
  const [editingPrescription, setEditingPrescription] =
    React.useState<DoctorPrescription | null>(null);
  const [preselectedPatientId, setPreselectedPatientId] = React.useState<
    string | null
  >(null);
  const [selectedPrescription, setSelectedPrescription] =
    React.useState<DoctorPrescription | null>(null);

  const fetchPrescriptionsAndPatients = React.useCallback(
    async (mode: "initial" | "refresh") => {
      if (mode === "refresh") {
        setIsRefreshing(true);
      }

      const [rxResult, patientResult] = await Promise.allSettled([
        doctorPrescriptionsService.listPrescriptions(undefined, authToken),
        doctorPatientsService.listPatients(undefined, authToken),
      ]);

      if (rxResult.status === "fulfilled") {
        if (rxResult.value.success && Array.isArray(rxResult.value.data)) {
          setPrescriptions(rxResult.value.data);
          setLoadError(null);
        } else {
          setLoadError(
            rxResult.value.message || "Unable to load prescriptions."
          );
        }
      } else {
        setLoadError(
          rxResult.reason instanceof Error
            ? rxResult.reason.message
            : "Unable to load prescriptions."
        );
      }

      if (patientResult.status === "fulfilled") {
        if (
          patientResult.value.success &&
          patientResult.value.data &&
          Array.isArray(patientResult.value.data.items)
        ) {
          setPatients(patientResult.value.data.items);
          setPatientsError(null);
        } else {
          setPatientsError(
            patientResult.value.message || "Unable to load authorized patients."
          );
        }
      } else {
        setPatientsError(
          patientResult.reason instanceof Error
            ? patientResult.reason.message
            : "Unable to load authorized patients."
        );
      }

      setIsInitialLoading(false);
      setIsLoadingPatients(false);
      setIsRefreshing(false);
    },
    [authToken]
  );

  const retryLoadPatients = React.useCallback(async () => {
    setIsLoadingPatients(true);
    setPatientsError(null);
    try {
      const response = await doctorPatientsService.listPatients(
        undefined,
        authToken
      );
      if (response.success && response.data?.items) {
        setPatients(response.data.items);
      } else {
        setPatientsError(
          response.message || "Unable to load authorized patients."
        );
      }
    } catch (err) {
      setPatientsError(
        err instanceof Error
          ? err.message
          : "Unable to load authorized patients."
      );
    } finally {
      setIsLoadingPatients(false);
    }
  }, [authToken]);

  React.useEffect(() => {
    let active = true;

    async function hydrate() {
      const [rxResult, patientResult] = await Promise.allSettled([
        doctorPrescriptionsService.listPrescriptions(undefined, authToken),
        doctorPatientsService.listPatients(undefined, authToken),
      ]);

      if (!active) return;

      if (rxResult.status === "fulfilled") {
        if (rxResult.value.success && Array.isArray(rxResult.value.data)) {
          setPrescriptions(rxResult.value.data);
          setLoadError(null);
        } else {
          setLoadError(
            rxResult.value.message || "Unable to load prescriptions."
          );
        }
      } else {
        setLoadError(
          rxResult.reason instanceof Error
            ? rxResult.reason.message
            : "Unable to load prescriptions."
        );
      }

      if (patientResult.status === "fulfilled") {
        if (
          patientResult.value.success &&
          patientResult.value.data &&
          Array.isArray(patientResult.value.data.items)
        ) {
          setPatients(patientResult.value.data.items);
          setPatientsError(null);
          if (typeof window !== "undefined") {
            const params = new URLSearchParams(window.location.search);
            const patientParam = params.get("patientId");
            const searchParam = params.get("search");
            if (searchParam) {
              setSearchQuery(searchParam);
            }
            if (
              patientParam &&
              patientResult.value.data.items.some((p) => p.id === patientParam)
            ) {
              setPreselectedPatientId(patientParam);
              setIsFormOpen(true);
            }
          }
        } else {
          setPatientsError(
            patientResult.value.message || "Unable to load authorized patients."
          );
        }
      } else {
        setPatientsError(
          patientResult.reason instanceof Error
            ? patientResult.reason.message
            : "Unable to load authorized patients."
        );
      }

      setIsInitialLoading(false);
      setIsLoadingPatients(false);
    }

    void hydrate();

    return () => {
      active = false;
    };
  }, [authToken]);

  const metrics = React.useMemo(
    () => computePrescriptionMetrics(prescriptions),
    [prescriptions]
  );

  const filteredPrescriptions = React.useMemo(
    () =>
      filterAndSortPrescriptions(prescriptions, {
        search: searchQuery,
        status: statusFilter,
        date: dateFilter,
        sort: sortOrder,
      }),
    [prescriptions, searchQuery, statusFilter, dateFilter, sortOrder]
  );

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    statusFilter !== "all" ||
    Boolean(dateFilter);

  const upsertPrescription = (updated: DoctorPrescription) => {
    setPrescriptions((prev) => {
      const exists = prev.some((item) => item.id === updated.id);
      if (exists) {
        return prev.map((item) => (item.id === updated.id ? updated : item));
      }
      return [updated, ...prev];
    });
  };

  const handleOpenNewModal = () => {
    setEditingPrescription(null);
    setSelectedPrescription(null);
    setIsFormOpen(true);
  };

  const handleOpenEditDraft = (rx: DoctorPrescription) => {
    setSelectedPrescription(null);
    setEditingPrescription(rx);
    setIsFormOpen(true);
  };

  const handleSavedPrescription = (
    saved: DoctorPrescription,
    action: "draft" | "issued"
  ) => {
    upsertPrescription(saved);
    setIsFormOpen(false);
    setEditingPrescription(null);
    const msg =
      action === "issued"
        ? `Prescription ${saved.prescriptionCode} has been issued for ${saved.patientName}.`
        : `Draft ${saved.prescriptionCode} saved for ${saved.patientName}.`;
    setFeedbackBanner(msg);
    showToast({
      variant: "success",
      title: action === "issued" ? "Prescription Issued" : "Draft Saved",
      message: msg,
    });
  };

  const handleIssuedFromDetails = (issued: DoctorPrescription) => {
    upsertPrescription(issued);
    setSelectedPrescription(issued);
    const msg = `Prescription ${issued.prescriptionCode} has been issued for ${issued.patientName}.`;
    setFeedbackBanner(msg);
    showToast({
      variant: "success",
      title: "Prescription Issued",
      message: msg,
    });
  };

  const handleCancelledFromDetails = (cancelled: DoctorPrescription) => {
    upsertPrescription(cancelled);
    setSelectedPrescription(cancelled);
    const msg = `Prescription ${cancelled.prescriptionCode} has been cancelled.`;
    setFeedbackBanner(msg);
    showToast({
      variant: "warning",
      title: "Prescription Cancelled",
      message: msg,
    });
  };

  const handleAmendedDraftCreated = (draft: DoctorPrescription) => {
    upsertPrescription(draft);
    setSelectedPrescription(null);
    setEditingPrescription(draft);
    setIsFormOpen(true);
    const msg = `Correction draft ${draft.prescriptionCode} created. Review and update details before issuing.`;
    setFeedbackBanner(msg);
    showToast({
      variant: "info",
      title: "Correction Draft Created",
      message: msg,
    });
  };

  const handleResetFilters = () => {
    setSearchQuery("");
    setStatusFilter("all");
    setDateFilter("");
    setSortOrder("newest");
  };

  const columns: DataTableColumn<DoctorPrescription>[] = [
    {
      key: "code",
      header: "Prescription ID",
      render: (row) => (
        <div>
          <p className="font-mono text-xs font-semibold text-slate-900">
            {row.prescriptionCode}
          </p>
          {row.supersedesPrescriptionId && (
            <p className="text-[11px] text-sky-700">Correction copy</p>
          )}
        </div>
      ),
    },
    {
      key: "patient",
      header: "Patient",
      render: (row) => (
        <div>
          <p className="font-medium text-slate-900">{row.patientName}</p>
          <p className="text-xs text-slate-500">
            {row.patientCode ?? row.patientId}
          </p>
        </div>
      ),
    },
    {
      key: "date",
      header: "Date",
      render: (row) => (
        <span className="text-xs text-slate-700 sm:text-sm">
          {formatDateOnly(row.issuedAt || row.prescribedAt)}
        </span>
      ),
    },
    {
      key: "diagnosis",
      header: "Diagnosis",
      render: (row) => (
        <span className="line-clamp-2 max-w-xs text-xs text-slate-700 sm:text-sm">
          {row.diagnosis}
        </span>
      ),
    },
    {
      key: "medicines",
      header: "Medicines",
      render: (row) => (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
          <Pill className="h-3.5 w-3.5 text-sky-600" />
          {row.medicines.length}{" "}
          {row.medicines.length === 1 ? "medicine" : "medicines"}
        </span>
      ),
    },
    {
      key: "doctor",
      header: "Doctor",
      render: (row) => (
        <span className="text-xs text-slate-600">{row.doctorName}</span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (row) => <PrescriptionStatusBadge status={row.status} />,
    },
    {
      key: "actions",
      header: "Actions",
      className: "text-right",
      render: (row) => (
        <div className="flex items-center justify-end gap-1.5">
          {canEditPrescription(row.status) && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => handleOpenEditDraft(row)}
              leftIcon={<Edit3 className="h-3.5 w-3.5" />}
            >
              Edit
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={() => setSelectedPrescription(row)}
            leftIcon={<Eye className="h-3.5 w-3.5" />}
          >
            View Details
          </Button>
        </div>
      ),
    },
  ];

  const isAnyModalOpen = isFormOpen || Boolean(selectedPrescription);

  return (
    <>
      <div
        className={cn("space-y-6", isAnyModalOpen ? "hb-print-hidden" : "")}
      >
        <PageHeader
          title="Prescriptions"
          description="Create, issue, review, and manage digital clinical prescriptions for your authorized patients."
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => void fetchPrescriptionsAndPatients("refresh")}
                isLoading={isRefreshing}
                leftIcon={<RefreshCw className="h-4 w-4" />}
              >
                Refresh
              </Button>
              <Link href={DOCTOR_ROUTES.dashboard}>
                <Button
                  variant="outline"
                  size="sm"
                  leftIcon={<ArrowLeft className="h-4 w-4" />}
                >
                  Dashboard
                </Button>
              </Link>
              <Button
                variant="primary"
                size="sm"
                onClick={handleOpenNewModal}
                leftIcon={<Plus className="h-4 w-4" />}
              >
                New Prescription
              </Button>
            </div>
          }
        />

        {env.useMockAuth && (
          <Alert variant="info" title="Mock data mode">
            Prescriptions are persisted locally per authenticated doctor for
            offline development. Issuing a prescription automatically syncs with
            each patient&apos;s medical record drawer.
          </Alert>
        )}

        {feedbackBanner && (
          <Alert variant="success" title="Prescription updated">
            <div className="flex items-center justify-between gap-2">
              <span>{feedbackBanner}</span>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Dismiss notification"
                onClick={() => setFeedbackBanner(null)}
                className="h-7 w-7 text-teal-700 hover:bg-teal-100"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </Alert>
        )}

        {/* Overview KPIs */}
        <section
          aria-label="Prescription metrics"
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
        >
          <StatCard
            label="Total Prescriptions"
            value={isInitialLoading ? "—" : metrics.total}
            helperText="Across all statuses"
            icon={FileText}
            accent="blue"
          />
          <StatCard
            label="Draft Prescriptions"
            value={isInitialLoading ? "—" : metrics.draft}
            helperText="Editable before issuing"
            icon={Edit3}
            accent="blue"
          />
          <StatCard
            label="Issued Prescriptions"
            value={isInitialLoading ? "—" : metrics.issued}
            helperText="Active clinical orders"
            icon={Pill}
            accent="teal"
          />
          <StatCard
            label="Cancelled & Expired"
            value={isInitialLoading ? "—" : metrics.cancelled + metrics.expired}
            helperText={`${metrics.cancelled} cancelled • ${metrics.expired} expired`}
            icon={FileText}
            accent="blue"
          />
        </section>

        {/* Directory Card */}
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Prescription Directory</CardTitle>
              <CardDescription>
                Search by patient name, prescription code, or diagnosis and
                filter by status or date.
              </CardDescription>
            </div>
            <span className="shrink-0 text-xs font-medium text-slate-500">
              Showing {filteredPrescriptions.length} of {prescriptions.length}{" "}
              records
            </span>
          </CardHeader>

          <CardContent className="space-y-4">
            {/* Status Filter Pills */}
            <div
              className="flex flex-wrap items-center gap-2"
              role="tablist"
              aria-label="Filter prescriptions by status"
            >
              {STATUS_TABS.map((tab) => {
                const isActive = statusFilter === tab.value;
                return (
                  <button
                    key={tab.value}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setStatusFilter(tab.value)}
                    className={cn(
                      "rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors",
                      isActive
                        ? "border-sky-600 bg-sky-600 text-white"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    )}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Search, Date & Sort Bar */}
            <div className="grid gap-3 md:grid-cols-12">
              <div className="md:col-span-5">
                <Input
                  aria-label="Search prescriptions"
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder="Search patient, Rx ID, or diagnosis..."
                  leftAddon={<Search className="h-4 w-4" />}
                />
              </div>
              <div className="md:col-span-3">
                <Input
                  aria-label="Filter by date"
                  type="date"
                  value={dateFilter}
                  onChange={(event) => setDateFilter(event.target.value)}
                />
              </div>
              <div className="md:col-span-3">
                <Select
                  aria-label="Sort prescriptions"
                  value={sortOrder}
                  onChange={(event) =>
                    setSortOrder(event.target.value as PrescriptionSortOrder)
                  }
                  options={SORT_OPTIONS}
                />
              </div>
              <div className="flex items-center md:col-span-1">
                {hasActiveFilters && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleResetFilters}
                    className="w-full"
                  >
                    Reset
                  </Button>
                )}
              </div>
            </div>
            {isInitialLoading ? (
              <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
                <Loader2 className="h-6 w-6 animate-spin text-sky-600" />
                <p className="text-sm font-medium text-slate-700">
                  Loading prescriptions...
                </p>
              </div>
            ) : loadError ? (
              <Alert variant="error" title="Unable to load prescriptions">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>{loadError}</span>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      void fetchPrescriptionsAndPatients("refresh")
                    }
                  >
                    Retry
                  </Button>
                </div>
              </Alert>
            ) : prescriptions.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-6 py-12 text-center">
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-sky-50 text-sky-600">
                  <FileText className="h-5 w-5" />
                </span>
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-slate-900">
                    No prescriptions yet
                  </p>
                  <p className="max-w-md text-xs text-slate-500">
                    Prescriptions you create or issue for authorized patients
                    will appear here.
                  </p>
                </div>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={handleOpenNewModal}
                  leftIcon={<Plus className="h-4 w-4" />}
                >
                  Create Prescription
                </Button>
              </div>
            ) : (
              <>
                {/* Desktop Table */}
                <div className="hidden md:block">
                  <DataTable
                    columns={columns}
                    data={filteredPrescriptions}
                    keyExtractor={(row) => row.id}
                    emptyTitle="No matching prescriptions"
                    emptyDescription="Adjust your search term, status tab, or date filter."
                    emptyAction={
                      hasActiveFilters ? (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={handleResetFilters}
                        >
                          Clear Filters
                        </Button>
                      ) : undefined
                    }
                  />
                </div>

                {/* Mobile Cards */}
                <div className="space-y-3 md:hidden">
                  {filteredPrescriptions.length === 0 ? (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center">
                      <p className="text-sm font-medium text-slate-900">
                        No matching prescriptions
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        Adjust your search term, status tab, or date filter.
                      </p>
                      {hasActiveFilters && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={handleResetFilters}
                          className="mt-3"
                        >
                          Clear Filters
                        </Button>
                      )}
                    </div>
                  ) : (
                    filteredPrescriptions.map((row) => (
                      <div
                        key={row.id}
                        className="space-y-3 rounded-xl border border-slate-200 bg-white p-4"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-mono text-xs font-semibold text-slate-900">
                              {row.prescriptionCode}
                            </p>
                            <p className="mt-0.5 text-sm font-semibold text-slate-900">
                              {row.patientName}
                            </p>
                          </div>
                          <PrescriptionStatusBadge status={row.status} />
                        </div>

                        <div className="space-y-1 text-xs text-slate-600">
                          <p>
                            <span className="font-medium text-slate-700">
                              Diagnosis:
                            </span>{" "}
                            {row.diagnosis}
                          </p>
                          <p>
                            <span className="font-medium text-slate-700">
                              Date:
                            </span>{" "}
                            {formatDateOnly(row.issuedAt || row.prescribedAt)}
                          </p>
                          <p>
                            <span className="font-medium text-slate-700">
                              Medicines:
                            </span>{" "}
                            {row.medicines.length}{" "}
                            {row.medicines.length === 1
                              ? "medicine"
                              : "medicines"}
                          </p>
                          <p>
                            <span className="font-medium text-slate-700">
                              Doctor:
                            </span>{" "}
                            {row.doctorName}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-2.5">
                          {canEditPrescription(row.status) && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleOpenEditDraft(row)}
                              leftIcon={<Edit3 className="h-3.5 w-3.5" />}
                            >
                              Edit
                            </Button>
                          )}
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setSelectedPrescription(row)}
                            leftIcon={<Eye className="h-3.5 w-3.5" />}
                          >
                            View Details
                          </Button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {isFormOpen && (
        <PrescriptionFormModal
          key={
            editingPrescription?.id ??
            (preselectedPatientId
              ? `new-rx-${preselectedPatientId}`
              : "new-prescription")
          }
          isOpen={isFormOpen}
          onClose={() => {
            setIsFormOpen(false);
            setEditingPrescription(null);
            setPreselectedPatientId(null);
          }}
          initialPrescription={editingPrescription}
          defaultPatientId={preselectedPatientId}
          patients={patients}
          isLoadingPatients={isLoadingPatients}
          patientsError={patientsError}
          onRetryPatients={() => void retryLoadPatients()}
          onSaved={handleSavedPrescription}
          token={token}
        />
      )}

      {selectedPrescription && (
        <PrescriptionDetailsModal
          key={`${selectedPrescription.id}-${selectedPrescription.updatedAt}`}
          isOpen={Boolean(selectedPrescription)}
          onClose={() => setSelectedPrescription(null)}
          prescription={selectedPrescription}
          onEditDraft={handleOpenEditDraft}
          onIssued={handleIssuedFromDetails}
          onCancelled={handleCancelledFromDetails}
          onAmendedDraftCreated={handleAmendedDraftCreated}
          token={token}
        />
      )}
    </>
  );
}
