"use client";

import * as React from "react";
import Link from "next/link";
import {
  CalendarCheck,
  Filter,
  LayoutDashboard,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Stethoscope,
  X,
} from "lucide-react";
import { LandingFooter, LandingNavbar } from "@/components/landing";
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  Input,
  Select,
} from "@/components/ui";
import { MEDICAL_SPECIALIZATIONS, PATIENT_ROUTES } from "@/constants";
import { AuthContext } from "@/context/AuthContext";
import { usePatientAuth } from "@/hooks";
import { parseIsoDateOnly } from "@/lib/patient-dashboard.helpers";
import {
  isPositiveIntegerId,
  normalizeDoctorDiscoveryFilters,
  serializeDoctorSearchQueryParams,
  toDoctorDirectoryItem,
  validateDoctorFeeRange,
} from "@/lib/patient-doctors.helpers";
import { ApiClientError, patientDoctorsService } from "@/services";
import type { PatientDoctorsAdapter } from "@/services/patient-doctors/patient-doctors.service";
import type {
  PatientConsultationType,
  PatientDoctorDirectoryItem,
  PatientDoctorDiscoveryFilters,
  PatientDoctorSearchParams,
  PatientDoctorSummary,
  SelectOption,
} from "@/types";
import { DoctorDirectoryCard } from "./DoctorDirectoryCard";

export interface DoctorDiscoveryFormState {
  query: string;
  specialization: string;
  consultationMode: "ALL" | PatientConsultationType;
  minFee: string;
  maxFee: string;
  availableDate: string;
}

export const DEFAULT_DOCTOR_DISCOVERY_STATE: DoctorDiscoveryFormState = {
  query: "",
  specialization: "",
  consultationMode: "ALL",
  minFee: "",
  maxFee: "",
  availableDate: "",
};

const CONSULTATION_MODE_OPTIONS: SelectOption[] = [
  { label: "All Modes", value: "ALL" },
  { label: "In-Person", value: "IN_PERSON" },
  { label: "Virtual", value: "VIRTUAL" },
];

const SEARCH_DEBOUNCE_MS = 300;

export interface ParsedDiscoveryFiltersResult {
  filters: PatientDoctorDiscoveryFilters;
  normalizedParams: PatientDoctorSearchParams;
  minFeeError?: string;
  maxFeeError?: string;
  rangeError?: string;
  dateError?: string;
  isValid: boolean;
}

export function parseFeeInputValue(raw: string): {
  value?: number;
  error?: string;
} {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { value: undefined };
  }

  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return { error: "Enter a non-negative number." };
  }

  return { value: parsed };
}

export function parseDiscoveryFormState(
  state: DoctorDiscoveryFormState
): ParsedDiscoveryFiltersResult {
  const minFeeParsed = parseFeeInputValue(state.minFee);
  const maxFeeParsed = parseFeeInputValue(state.maxFee);

  const feeValidation = validateDoctorFeeRange(
    minFeeParsed.value,
    maxFeeParsed.value
  );

  const minFeeError = minFeeParsed.error ?? feeValidation.minFeeError;
  const maxFeeError = maxFeeParsed.error ?? feeValidation.maxFeeError;
  const rangeError = feeValidation.rangeError;

  const trimmedDate = state.availableDate.trim();
  let dateError: string | undefined;
  if (trimmedDate && !parseIsoDateOnly(trimmedDate)) {
    dateError = "Enter a valid date (YYYY-MM-DD).";
  }

  const filters: PatientDoctorDiscoveryFilters = {
    query: state.query,
    specialization: state.specialization,
    consultationMode: state.consultationMode,
    minFee: minFeeParsed.value,
    maxFee: maxFeeParsed.value,
    availableDate: trimmedDate || undefined,
  };

  const normalizedParams = normalizeDoctorDiscoveryFilters(filters);
  const isValid = Boolean(
    !minFeeError && !maxFeeError && !rangeError && !dateError
  );

  return {
    filters,
    normalizedParams,
    minFeeError,
    maxFeeError,
    rangeError,
    dateError,
    isValid,
  };
}

export function hasActiveDiscoveryFilters(
  state: DoctorDiscoveryFormState
): boolean {
  return Boolean(
    state.query.trim() ||
      state.specialization.trim() ||
      state.consultationMode !== "ALL" ||
      state.minFee.trim() ||
      state.maxFee.trim() ||
      state.availableDate.trim()
  );
}

export function buildCanonicalDoctorQueryKey(
  params: PatientDoctorSearchParams
): string {
  const serialized = serializeDoctorSearchQueryParams(params);
  const entries = Object.entries(serialized)
    .filter(([, value]) => value !== undefined)
    .sort(([a], [b]) => a.localeCompare(b));
  return JSON.stringify(entries);
}

export function buildSpecializationOptions(
  doctors: readonly Pick<PatientDoctorDirectoryItem, "specialization">[],
  selectedSpecialization?: string
): SelectOption[] {
  const seen = new Set<string>();
  const options: SelectOption[] = [{ label: "All Specializations", value: "" }];

  const addOption = (rawValue: string | undefined | null) => {
    const trimmed = rawValue?.trim();
    if (!trimmed || seen.has(trimmed)) return;
    seen.add(trimmed);
    options.push({ label: trimmed, value: trimmed });
  };

  for (const doctor of doctors) {
    addOption(doctor.specialization);
  }

  if (selectedSpecialization) {
    addOption(selectedSpecialization);
  }

  for (const spec of MEDICAL_SPECIALIZATIONS) {
    addOption(spec.value);
  }

  return options;
}

export function sanitizeDoctorDirectoryItems(
  raw: unknown
): PatientDoctorDirectoryItem[] {
  if (!Array.isArray(raw)) {
    return [];
  }

  const sanitized: PatientDoctorDirectoryItem[] = [];
  const seenUserIds = new Set<number>();
  for (const item of raw) {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      continue;
    }

    const candidate = item as Partial<PatientDoctorSummary>;
    if (
      !isPositiveIntegerId(candidate.userId) ||
      seenUserIds.has(candidate.userId) ||
      typeof candidate.fullName !== "string" ||
      candidate.fullName.trim().length === 0
    ) {
      continue;
    }
    seenUserIds.add(candidate.userId);

    const safeSummary: PatientDoctorSummary = {
      id: isPositiveIntegerId(candidate.id) ? candidate.id : candidate.userId,
      userId: candidate.userId,
      fullName: candidate.fullName.trim(),
      email: "",
      phone: "",
      specialization:
        typeof candidate.specialization === "string" &&
        candidate.specialization.trim().length > 0
          ? candidate.specialization.trim()
          : "General Practice",
      qualification:
        typeof candidate.qualification === "string"
          ? candidate.qualification.trim()
          : "",
      experienceYears:
        typeof candidate.experienceYears === "number" &&
        Number.isFinite(candidate.experienceYears)
          ? candidate.experienceYears
          : 0,
      consultationFee:
        typeof candidate.consultationFee === "number" &&
        Number.isFinite(candidate.consultationFee)
          ? candidate.consultationFee
          : 0,
      profileImage:
        typeof candidate.profileImage === "string"
          ? candidate.profileImage
          : null,
      bio: typeof candidate.bio === "string" ? candidate.bio : null,
      clinicAddress:
        typeof candidate.clinicAddress === "string"
          ? candidate.clinicAddress
          : null,
      consultationModes: Array.isArray(candidate.consultationModes)
        ? candidate.consultationModes
        : [],
      verificationStatus:
        typeof candidate.verificationStatus === "string"
          ? candidate.verificationStatus
          : "PENDING",
      availableSlots: Array.isArray(candidate.availableSlots)
        ? candidate.availableSlots
        : [],
      createdAt:
        typeof candidate.createdAt === "string" ? candidate.createdAt : "",
      updatedAt:
        typeof candidate.updatedAt === "string" ? candidate.updatedAt : "",
    };

    sanitized.push(toDoctorDirectoryItem(safeSummary));
  }

  return sanitized;
}

export async function fetchDoctorDirectoryResults(
  params: PatientDoctorSearchParams,
  options: {
    signal?: AbortSignal;
    service?: Pick<PatientDoctorsAdapter, "listDoctors" | "searchDoctors">;
  } = {}
): Promise<PatientDoctorDirectoryItem[]> {
  const service = options.service ?? patientDoctorsService;
  const serialized = serializeDoctorSearchQueryParams(params);
  const hasFilters = Object.keys(serialized).length > 0;

  const response = hasFilters
    ? await service.searchDoctors(params, { signal: options.signal })
    : await service.listDoctors(undefined, { signal: options.signal });

  return sanitizeDoctorDirectoryItems(response.data);
}

export interface ActiveFilterChip {
  key: keyof DoctorDiscoveryFormState;
  label: string;
}

export function getActiveFilterChips(
  state: DoctorDiscoveryFormState
): ActiveFilterChip[] {
  const chips: ActiveFilterChip[] = [];

  if (state.query.trim()) {
    chips.push({ key: "query", label: `Name: "${state.query.trim()}"` });
  }
  if (state.specialization.trim()) {
    chips.push({
      key: "specialization",
      label: `Specialization: ${state.specialization.trim()}`,
    });
  }
  if (state.consultationMode !== "ALL") {
    chips.push({
      key: "consultationMode",
      label:
        state.consultationMode === "IN_PERSON"
          ? "Mode: In-Person"
          : "Mode: Virtual",
    });
  }
  if (state.minFee.trim()) {
    chips.push({ key: "minFee", label: `Min Fee: ₹${state.minFee.trim()}` });
  }
  if (state.maxFee.trim()) {
    chips.push({ key: "maxFee", label: `Max Fee: ₹${state.maxFee.trim()}` });
  }
  if (state.availableDate.trim()) {
    chips.push({
      key: "availableDate",
      label: `Available: ${state.availableDate.trim()}`,
    });
  }

  return chips;
}

function getReadableErrorMessage(error: unknown): string {
  if (error instanceof ApiClientError) {
    return error.message || "Unable to load doctors right now.";
  }
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return "Unable to load doctors right now. Please try again.";
}

function isAbortError(error: unknown): boolean {
  if (error instanceof DOMException && error.name === "AbortError") {
    return true;
  }
  if (error instanceof Error && error.name === "AbortError") {
    return true;
  }
  return false;
}

function DoctorDirectorySkeleton() {
  return (
    <div
      aria-label="Loading doctors"
      className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3"
    >
      {Array.from({ length: 6 }).map((_, index) => (
        <Card key={index} className="overflow-hidden">
          <CardContent className="space-y-4 p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="h-12 w-12 animate-pulse rounded-full bg-slate-200" />
                <div className="space-y-2">
                  <div className="h-4 w-36 animate-pulse rounded bg-slate-200" />
                  <div className="h-3 w-24 animate-pulse rounded bg-slate-200" />
                </div>
              </div>
              <div className="h-6 w-20 animate-pulse rounded-full bg-slate-200" />
            </div>
            <div className="grid grid-cols-2 gap-2.5 rounded-xl bg-slate-100 p-3">
              <div className="h-8 animate-pulse rounded bg-slate-200" />
              <div className="h-8 animate-pulse rounded bg-slate-200" />
            </div>
            <div className="h-10 animate-pulse rounded-xl bg-slate-100" />
            <div className="h-10 animate-pulse rounded-lg bg-slate-200" />
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

export interface DoctorDiscoveryWorkspaceProps {
  initialDoctors?: PatientDoctorSummary[] | PatientDoctorDirectoryItem[];
  initialError?: string | null;
  initialLoading?: boolean;
  initialFilters?: Partial<DoctorDiscoveryFormState>;
  referenceNow?: string;
  service?: Pick<PatientDoctorsAdapter, "listDoctors" | "searchDoctors">;
}

export function DoctorDiscoveryWorkspace({
  initialDoctors,
  initialError = null,
  initialLoading,
  initialFilters,
  referenceNow,
  service,
}: DoctorDiscoveryWorkspaceProps) {
  const { isAuthenticated, isLoading: isAuthLoading, user, profile } =
    usePatientAuth();
  const doctorAuth = React.useContext(AuthContext);

  const isPatientSession = Boolean(
    !isAuthLoading &&
      isAuthenticated &&
      user?.role === "PATIENT" &&
      profile
  );

  const isNonPatientSignedIn = Boolean(
    !isPatientSession &&
      (doctorAuth?.isAuthenticated ||
        (!isAuthLoading && user && user.role !== "PATIENT"))
  );

  const [formState, setFormState] = React.useState<DoctorDiscoveryFormState>({
    ...DEFAULT_DOCTOR_DISCOVERY_STATE,
    ...initialFilters,
  });

  const initialSanitizedDoctors = React.useMemo(
    () =>
      initialDoctors !== undefined
        ? sanitizeDoctorDirectoryItems(initialDoctors)
        : [],
    [initialDoctors]
  );

  const [doctors, setDoctors] = React.useState<PatientDoctorDirectoryItem[]>(
    initialSanitizedDoctors
  );
  const [observedSpecializations, setObservedSpecializations] =
    React.useState<string[]>(() =>
      Array.from(
        new Set(
          initialSanitizedDoctors
            .map((doc) => doc.specialization.trim())
            .filter(Boolean)
        )
      )
    );
  const [isInitialLoading, setIsInitialLoading] = React.useState<boolean>(
    initialLoading !== undefined
      ? initialLoading
      : initialDoctors === undefined && !initialError
  );
  const [isUpdating, setIsUpdating] = React.useState<boolean>(false);
  const [error, setError] = React.useState<string | null>(initialError);

  const hasMountedRef = React.useRef(false);
  const hasLoadedOnceRef = React.useRef(
    initialDoctors !== undefined || Boolean(initialError)
  );
  const requestIdRef = React.useRef(0);
  const abortControllerRef = React.useRef<AbortController | null>(null);
  const lastExecutedKeyRef = React.useRef<string | null>(
    initialDoctors !== undefined
      ? buildCanonicalDoctorQueryKey(
          parseDiscoveryFormState({
            ...DEFAULT_DOCTOR_DISCOVERY_STATE,
            ...initialFilters,
          }).normalizedParams
        )
      : null
  );

  const parsedFilters = React.useMemo(
    () => parseDiscoveryFormState(formState),
    [formState]
  );

  const runSearch = React.useCallback(
    async (
      nextState: DoctorDiscoveryFormState,
      options: { force?: boolean } = {}
    ) => {
      const parsed = parseDiscoveryFormState(nextState);
      if (!parsed.isValid) {
        return;
      }

      const queryKey = buildCanonicalQuerySafe(parsed.normalizedParams);
      if (
        !options.force &&
        queryKey !== null &&
        queryKey === lastExecutedKeyRef.current &&
        hasLoadedOnceRef.current
      ) {
        return;
      }

      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      const currentRequestId = requestIdRef.current + 1;
      requestIdRef.current = currentRequestId;

      if (!hasLoadedOnceRef.current) {
        setIsInitialLoading(true);
      } else {
        setIsUpdating(true);
      }
      setError(null);

      try {
        const items = await fetchDoctorDirectoryResults(
          parsed.normalizedParams,
          {
            signal: controller.signal,
            service,
          }
        );

        if (
          controller.signal.aborted ||
          currentRequestId !== requestIdRef.current
        ) {
          return;
        }

        lastExecutedKeyRef.current = queryKey;
        hasLoadedOnceRef.current = true;
        setDoctors(items);
        setObservedSpecializations((prev) => {
          const next = new Set(prev);
          for (const item of items) {
            const trimmed = item.specialization.trim();
            if (trimmed) next.add(trimmed);
          }
          return Array.from(next);
        });
        setError(null);
      } catch (err) {
        if (
          isAbortError(err) ||
          controller.signal.aborted ||
          currentRequestId !== requestIdRef.current
        ) {
          return;
        }
        hasLoadedOnceRef.current = true;
        setError(getReadableErrorMessage(err));
      } finally {
        if (currentRequestId === requestIdRef.current) {
          setIsInitialLoading(false);
          setIsUpdating(false);
        }
      }
    },
    [service]
  );

  React.useEffect(() => {
    const isInitialMount = !hasMountedRef.current;
    if (isInitialMount) {
      hasMountedRef.current = true;
      if (initialDoctors !== undefined || initialError) {
        return;
      }
    }

    if (!parsedFilters.isValid) {
      return;
    }

    const delayMs = isInitialMount ? 0 : SEARCH_DEBOUNCE_MS;
    const timer = window.setTimeout(() => {
      void runSearch(formState, isInitialMount ? { force: true } : undefined);
    }, delayMs);

    return () => {
      window.clearTimeout(timer);
    };
  }, [
    formState,
    initialDoctors,
    initialError,
    parsedFilters.isValid,
    runSearch,
  ]);

  React.useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const specializationOptions = React.useMemo(() => {
    const pseudoDoctors = observedSpecializations.map((specialization) => ({
      specialization,
    }));
    return buildSpecializationOptions(
      pseudoDoctors.length > 0 ? pseudoDoctors : doctors,
      formState.specialization
    );
  }, [doctors, formState.specialization, observedSpecializations]);

  const activeChips = React.useMemo(
    () => getActiveFilterChips(formState),
    [formState]
  );
  const filtersActive = activeChips.length > 0;

  const handleClearSearch = () => {
    setFormState((prev) => ({ ...prev, query: "" }));
  };

  const handleClearAllFilters = () => {
    setFormState(DEFAULT_DOCTOR_DISCOVERY_STATE);
  };

  const handleRemoveChip = (key: keyof DoctorDiscoveryFormState) => {
    setFormState((prev) => ({
      ...prev,
      [key]: key === "consultationMode" ? "ALL" : "",
    }));
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void runSearch(formState, { force: true });
  };

  const handleRetry = () => {
    void runSearch(formState, { force: true });
  };

  const workspaceBody = (
    <div className="space-y-6">
      {/* Page Header */}
      <section className="relative overflow-hidden rounded-3xl border border-slate-200/85 bg-[#0b1f3a] p-6 text-white shadow-lg sm:p-8 lg:flex lg:items-center lg:justify-between lg:gap-8">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/welcome-splash.jpg"
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-cover object-center opacity-25"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#0b1f3a]/95 via-[#0d3b5c]/85 to-[#0f766e]/75"
        />

        <div className="relative z-10 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-300/35 bg-teal-400/15 px-3.5 py-1 text-xs font-semibold text-teal-100 backdrop-blur-md">
              <Stethoscope className="h-3.5 w-3.5 text-teal-300" aria-hidden="true" />
              {isPatientSession ? "Patient Portal Directory" : "Public Directory"}
            </span>
            {isPatientSession && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/35 bg-emerald-400/15 px-3.5 py-1 text-xs font-semibold text-emerald-100 backdrop-blur-md">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                Signed in as {profile?.fullName || user?.fullName}
              </span>
            )}
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-white sm:text-4xl">
            Find Doctors
          </h1>
          <p className="max-w-2xl text-[15px] leading-relaxed text-sky-100/90">
            Search verified HealBytes specialists by name, specialization,
            consultation mode, fee in INR, and open availability.
          </p>
        </div>

        <div className="relative z-10 mt-5 flex flex-wrap items-center gap-2.5 lg:mt-0">
          {isPatientSession ? (
            <>
              <Link
                href={PATIENT_ROUTES.dashboard}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 text-sm font-semibold text-white backdrop-blur-md transition-colors hover:bg-white/20"
              >
                <LayoutDashboard className="h-4 w-4 text-sky-200" aria-hidden="true" />
                Dashboard
              </Link>
              <Link
                href={PATIENT_ROUTES.appointments}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-sky-500 px-5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-sky-600"
              >
                <CalendarCheck className="h-4 w-4" aria-hidden="true" />
                My Appointments
              </Link>
            </>
          ) : (
            <Link
              href={PATIENT_ROUTES.login}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-white px-5 text-sm font-semibold text-[#0b1f3a] shadow-sm transition-colors hover:bg-sky-50"
            >
              Patient Sign In
            </Link>
          )}
        </div>
      </section>

      {isNonPatientSignedIn && (
        <Alert variant="info" title="Public Browsing Mode">
          You are currently signed in with a non-patient account. You can browse
          the public doctor directory, while patient appointment booking
          requires a Patient Portal account.
        </Alert>
      )}

      {/* Search & Filters Card */}
      <Card>
        <CardContent className="p-5">
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="relative flex-1">
                <Input
                  label="Search by doctor name"
                  placeholder="e.g. Dr. Kavita Rao"
                  value={formState.query}
                  onChange={(event) =>
                    setFormState((prev) => ({
                      ...prev,
                      query: event.target.value,
                    }))
                  }
                  leftAddon={<Search className="h-4 w-4" aria-hidden="true" />}
                  rightAddon={
                    formState.query ? (
                      <button
                        type="button"
                        onClick={handleClearSearch}
                        aria-label="Clear search"
                        className="rounded p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </button>
                    ) : undefined
                  }
                />
              </div>

              <div className="flex items-center gap-2">
                <Button type="submit" variant="primary" disabled={!parsedFilters.isValid}>
                  <Search className="h-4 w-4" aria-hidden="true" />
                  Search
                </Button>
                {filtersActive && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleClearAllFilters}
                  >
                    Clear All
                  </Button>
                )}
              </div>
            </div>

            <div className="border-t border-slate-100 pt-4">
              <div className="mb-3 flex items-center gap-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Filter Specialists</span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <Select
                  label="Specialization"
                  value={formState.specialization}
                  onChange={(event) =>
                    setFormState((prev) => ({
                      ...prev,
                      specialization: event.target.value,
                    }))
                  }
                  options={specializationOptions}
                />

                <Select
                  label="Consultation Mode"
                  value={formState.consultationMode}
                  onChange={(event) =>
                    setFormState((prev) => ({
                      ...prev,
                      consultationMode: event.target
                        .value as DoctorDiscoveryFormState["consultationMode"],
                    }))
                  }
                  options={CONSULTATION_MODE_OPTIONS}
                />

                <Input
                  label="Min Fee (₹)"
                  type="number"
                  min={0}
                  step={50}
                  placeholder="0"
                  value={formState.minFee}
                  error={parsedFilters.minFeeError}
                  onChange={(event) =>
                    setFormState((prev) => ({
                      ...prev,
                      minFee: event.target.value,
                    }))
                  }
                />

                <Input
                  label="Max Fee (₹)"
                  type="number"
                  min={0}
                  step={50}
                  placeholder="Any"
                  value={formState.maxFee}
                  error={
                    parsedFilters.maxFeeError ?? parsedFilters.rangeError
                  }
                  onChange={(event) =>
                    setFormState((prev) => ({
                      ...prev,
                      maxFee: event.target.value,
                    }))
                  }
                />

                <Input
                  label="Available Date"
                  type="date"
                  value={formState.availableDate}
                  error={parsedFilters.dateError}
                  onChange={(event) =>
                    setFormState((prev) => ({
                      ...prev,
                      availableDate: event.target.value,
                    }))
                  }
                />
              </div>
            </div>

            {/* Active Filters Bar */}
            {filtersActive && (
              <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500">
                  <Filter className="h-3.5 w-3.5" aria-hidden="true" />
                  Active filters:
                </span>
                {activeChips.map((chip) => (
                  <button
                    key={chip.key}
                    type="button"
                    onClick={() => handleRemoveChip(chip.key)}
                    aria-label={`Remove filter ${chip.label}`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-medium text-sky-700 transition-colors hover:bg-sky-100"
                  >
                    <span>{chip.label}</span>
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                ))}
                <button
                  type="button"
                  onClick={handleClearAllFilters}
                  className="text-xs font-semibold text-slate-600 underline-offset-2 hover:text-slate-900 hover:underline"
                >
                  Clear all filters
                </button>
              </div>
            )}
          </form>
        </CardContent>
      </Card>

      {/* Results Summary Bar */}
      {!isInitialLoading && !error && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-slate-600">
            Showing{" "}
            <span className="font-semibold text-slate-900">
              {doctors.length}
            </span>{" "}
            {doctors.length === 1 ? "doctor" : "doctors"}
            {filtersActive ? " matching your criteria" : ""}
          </p>
          {isUpdating && (
            <Badge variant="primary" dot>
              Updating results...
            </Badge>
          )}
        </div>
      )}

      {/* Main Content States */}
      {isInitialLoading ? (
        <DoctorDirectorySkeleton />
      ) : error ? (
        <Alert variant="error" title="Could not load doctors">
          <div className="space-y-3">
            <p>{error}</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleRetry}
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Retry
            </Button>
          </div>
        </Alert>
      ) : doctors.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500">
              <Stethoscope className="h-6 w-6" aria-hidden="true" />
            </div>
            <h2 className="mt-4 text-base font-semibold text-slate-900">
              {filtersActive
                ? "No doctors match your search"
                : "No doctors available right now"}
            </h2>
            <p className="mt-1.5 max-w-md text-sm text-slate-500">
              {filtersActive
                ? "Try adjusting your search query, specialization, fee range, or selected date."
                : "Please check back shortly or refresh to view available specialists."}
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              {filtersActive ? (
                <Button
                  type="button"
                  variant="primary"
                  onClick={handleClearAllFilters}
                >
                  Clear all filters
                </Button>
              ) : (
                <Button type="button" variant="outline" onClick={handleRetry}>
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  Refresh
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      ) : (
        <div
          aria-busy={isUpdating || undefined}
          className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3"
        >
          {doctors.map((doctor) => (
            <DoctorDirectoryCard
              key={doctor.doctorId}
              doctor={doctor}
              referenceNow={referenceNow}
            />
          ))}
        </div>
      )}
    </div>
  );

  if (isPatientSession) {
    return workspaceBody;
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <LandingNavbar />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
        {workspaceBody}
      </main>
      <LandingFooter />
    </div>
  );
}

function buildCanonicalQuerySafe(
  params: PatientDoctorSearchParams
): string | null {
  try {
    return buildCanonicalDoctorQueryKey(params);
  } catch {
    return null;
  }
}
