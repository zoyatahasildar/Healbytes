"use client";

import * as React from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ExternalLink,
  FileText,
  Link2,
  Loader2,
  Play,
  RefreshCw,
  Save,
  Stethoscope,
  Video,
} from "lucide-react";
import { DOCTOR_ROUTES } from "@/constants";
import { useToast } from "@/context";
import { useAuth } from "@/hooks";
import { formatDateOnly, formatDateTime, formatTimeOnly } from "@/lib/formatters";
import { doctorAppointmentsService } from "@/services";
import type { DoctorAppointment } from "@/types";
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
  Input,
  Textarea,
} from "@/components/ui";
import { AppointmentStatusBadge } from "./appointments/AppointmentStatusBadge";
import { StatCard } from "./StatCard";

type ConsultationTab = "active" | "upcoming" | "completed" | "all";

export function DoctorConsultationsWorkspace() {
  const { token } = useAuth();
  const { showToast } = useToast();

  const [consultations, setConsultations] = React.useState<DoctorAppointment[]>(
    []
  );
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [activeTab, setActiveTab] = React.useState<ConsultationTab>("all");
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<string | null>(null);
  const [busyAction, setBusyAction] = React.useState<string | null>(null);

  const [meetingDraft, setMeetingDraft] = React.useState("");
  const [assessmentDraft, setAssessmentDraft] = React.useState("");
  const [notesDraft, setNotesDraft] = React.useState("");

  const loadConsultations = React.useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = doctorAppointmentsService.listConsultations
        ? await doctorAppointmentsService.listConsultations(token ?? undefined)
        : await doctorAppointmentsService.listAppointments(
            undefined,
            token ?? undefined
          );
      const relevant = response.data.filter((a) =>
        ["in_progress", "confirmed", "rescheduled", "completed"].includes(
          a.status
        )
      );
      setConsultations(relevant);
      setSelectedId((prev) =>
        prev && relevant.some((a) => a.id === prev)
          ? prev
          : relevant[0]?.id ?? null
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load consultation queue."
      );
    } finally {
      setIsLoading(false);
    }
  }, [token]);

  React.useEffect(() => {
    let active = true;
    async function hydrate() {
      try {
        const response = doctorAppointmentsService.listConsultations
          ? await doctorAppointmentsService.listConsultations(
              token ?? undefined
            )
          : await doctorAppointmentsService.listAppointments(
              undefined,
              token ?? undefined
            );
        if (!active) return;
        const relevant = response.data.filter((a) =>
          ["in_progress", "confirmed", "rescheduled", "completed"].includes(
            a.status
          )
        );
        setConsultations(relevant);
        const first = relevant[0] ?? null;
        setSelectedId(first?.id ?? null);
        setMeetingDraft(first?.meetingUrl ?? "");
        setAssessmentDraft(first?.clinicalAssessment ?? "");
        setNotesDraft(first?.consultationNotes ?? "");
        setError(null);
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load consultation queue."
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

  const selected = React.useMemo(
    () => consultations.find((c) => c.id === selectedId) ?? null,
    [consultations, selectedId]
  );

  const selectConsultation = (item: DoctorAppointment) => {
    setSelectedId(item.id);
    setMeetingDraft(item.meetingUrl ?? "");
    setAssessmentDraft(item.clinicalAssessment ?? "");
    setNotesDraft(item.consultationNotes ?? "");
    setFeedback(null);
    setError(null);
  };

  const filtered = React.useMemo(() => {
    switch (activeTab) {
      case "active":
        return consultations.filter((c) => c.status === "in_progress");
      case "upcoming":
        return consultations.filter(
          (c) => c.status === "confirmed" || c.status === "rescheduled"
        );
      case "completed":
        return consultations.filter((c) => c.status === "completed");
      default:
        return consultations;
    }
  }, [activeTab, consultations]);

  const metrics = React.useMemo(
    () => ({
      inProgress: consultations.filter((c) => c.status === "in_progress")
        .length,
      readyToStart: consultations.filter(
        (c) => c.status === "confirmed" || c.status === "rescheduled"
      ).length,
      completed: consultations.filter((c) => c.status === "completed").length,
      virtual: consultations.filter((c) => c.mode === "video").length,
    }),
    [consultations]
  );

  const upsertConsultation = (updated: DoctorAppointment) => {
    setConsultations((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item))
    );
  };

  const handleStartConsultation = async (appt: DoctorAppointment) => {
    if (busyAction) return;
    setBusyAction("start");
    setError(null);
    setFeedback(null);
    try {
      const res = await doctorAppointmentsService.startConsultation(
        appt.id,
        token ?? undefined
      );
      upsertConsultation(res.data.appointment);
      const msg = `Consultation with ${appt.patientName} is now In Progress.`;
      setFeedback(msg);
      showToast({ variant: "info", title: "Consultation Started", message: msg });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Unable to start consultation.";
      setError(msg);
      showToast({ variant: "error", title: "Consultation Error", message: msg });
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveMeetingLink = async () => {
    if (!selected || !doctorAppointmentsService.updateMeetingLink || busyAction) return;
    if (!meetingDraft.trim()) {
      setError("Enter a valid HTTPS virtual consultation URL.");
      return;
    }
    setBusyAction("link");
    setError(null);
    setFeedback(null);
    try {
      const res = await doctorAppointmentsService.updateMeetingLink(
        selected.id,
        meetingDraft.trim(),
        token ?? undefined
      );
      upsertConsultation(res.data);
      const msg = "Virtual consultation link updated.";
      setFeedback(msg);
      showToast({ variant: "success", title: "Meeting Link Saved", message: msg });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Unable to update meeting link.";
      setError(msg);
      showToast({ variant: "error", title: "Meeting Link Error", message: msg });
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveNotes = async () => {
    if (!selected || !doctorAppointmentsService.updateConsultationNotes || busyAction) return;
    setBusyAction("notes");
    setError(null);
    setFeedback(null);
    try {
      const res = await doctorAppointmentsService.updateConsultationNotes(
        selected.id,
        {
          clinicalAssessment: assessmentDraft,
          consultationNotes: notesDraft,
        },
        token ?? undefined
      );
      upsertConsultation(res.data);
      const msg = "Clinical assessment and consultation notes saved.";
      setFeedback(msg);
      showToast({ variant: "success", title: "Clinical Notes Saved", message: msg });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Unable to save clinical notes.";
      setError(msg);
      showToast({ variant: "error", title: "Save Notes Error", message: msg });
    } finally {
      setBusyAction(null);
    }
  };

  const handleComplete = async (appt: DoctorAppointment) => {
    if (busyAction) return;
    setBusyAction("complete");
    setError(null);
    setFeedback(null);
    try {
      const res = await doctorAppointmentsService.completeAppointment(
        appt.id,
        token ?? undefined,
        {
          clinicalAssessment: assessmentDraft,
          consultationNotes: notesDraft,
        }
      );
      upsertConsultation(res.data.appointment);
      const msg = `Consultation with ${appt.patientName} marked Completed.`;
      setFeedback(msg);
      showToast({ variant: "success", title: "Consultation Completed", message: msg });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Unable to complete consultation.";
      setError(msg);
      showToast({ variant: "error", title: "Completion Failed", message: msg });
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Consultations Workspace"
        description="Launch active appointments, manage virtual video rooms, document clinical notes, and issue prescriptions."
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void loadConsultations()}
            disabled={isLoading}
            leftIcon={<RefreshCw className="h-4 w-4" />}
          >
            Refresh Queue
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="In Progress"
          value={metrics.inProgress}
          icon={Play}
          accent="blue"
        />
        <StatCard
          label="Ready to Start"
          value={metrics.readyToStart}
          icon={Stethoscope}
          accent="teal"
        />
        <StatCard
          label="Completed"
          value={metrics.completed}
          icon={CheckCircle2}
          accent="teal"
        />
        <StatCard
          label="Virtual Sessions"
          value={metrics.virtual}
          icon={Video}
          accent="blue"
        />
      </div>

      {error && (
        <Alert variant="error" title="Consultation action failed">
          {error}
        </Alert>
      )}
      {feedback && (
        <Alert variant="success" title="Updated">
          {feedback}
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5" padding="none">
          <div className="border-b border-slate-100 p-4">
            <h3 className="text-sm font-semibold text-slate-900">
              Consultation Queue
            </h3>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {(
                [
                  { id: "all", label: "All" },
                  { id: "active", label: "In Progress" },
                  { id: "upcoming", label: "Ready" },
                  { id: "completed", label: "Completed" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                    activeTab === tab.id
                      ? "bg-sky-600 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="max-h-[560px] divide-y divide-slate-100 overflow-y-auto">
            {isLoading ? (
              <div className="flex items-center justify-center gap-2 py-12 text-xs text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin text-sky-600" />
                Loading consultations...
              </div>
            ) : filtered.length === 0 ? (
              <div className="px-5 py-12 text-center text-xs text-slate-500">
                No consultations match the selected filter. Approve pending
                appointments to schedule consultations here.
              </div>
            ) : (
              filtered.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectConsultation(item)}
                  className={`w-full px-4 py-3.5 text-left transition-colors hover:bg-slate-50 ${
                    selectedId === item.id ? "bg-sky-50/70" : ""
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {item.patientName}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {item.appointmentDate
                          ? formatDateOnly(item.appointmentDate)
                          : formatDateTime(item.scheduledAt)}{" "}
                        • {item.startTime ? formatTimeOnly(item.startTime) : ""}
                      </p>
                    </div>
                    <AppointmentStatusBadge status={item.status} />
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <Badge variant={item.mode === "video" ? "primary" : "neutral"}>
                      {item.mode === "video" ? "Virtual Video" : "In-Person"}
                    </Badge>
                    {item.reason && (
                      <span className="truncate text-xs text-slate-500">
                        {item.reason}
                      </span>
                    )}
                  </div>
                </button>
              ))
            )}
          </div>
        </Card>

        <Card className="lg:col-span-7">
          {!selected ? (
            <div className="flex min-h-[420px] flex-col items-center justify-center text-center">
              <Stethoscope className="h-8 w-8 text-slate-300" />
              <p className="mt-3 text-sm font-semibold text-slate-800">
                Select a consultation
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Pick an appointment from the queue to start the session, edit
                meeting details, or save clinical notes.
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              <CardHeader>
                <div>
                  <CardTitle>{selected.patientName}</CardTitle>
                  <CardDescription>
                    Appointment #{selected.id} •{" "}
                    {selected.mode === "video" ? "Virtual Video" : "In-Person"}{" "}
                    •{" "}
                    {selected.appointmentDate
                      ? `${formatDateOnly(selected.appointmentDate)} at ${formatTimeOnly(selected.startTime || "")}`
                      : formatDateTime(selected.scheduledAt)}
                  </CardDescription>
                </div>
                <AppointmentStatusBadge status={selected.status} />
              </CardHeader>

              <CardContent className="space-y-5">
                {selected.reason && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-sm">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Chief Complaint / Visit Reason
                    </p>
                    <p className="mt-1 text-slate-800">{selected.reason}</p>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2.5">
                  {(selected.status === "confirmed" ||
                    selected.status === "rescheduled") && (
                    <Button
                      type="button"
                      variant="primary"
                      isLoading={busyAction === "start"}
                      onClick={() => void handleStartConsultation(selected)}
                      leftIcon={<Play className="h-4 w-4" />}
                    >
                      Start Consultation
                    </Button>
                  )}

                  {(selected.status === "in_progress" ||
                    selected.status === "confirmed" ||
                    selected.status === "rescheduled") && (
                    <Button
                      type="button"
                      variant="secondary"
                      isLoading={busyAction === "complete"}
                      onClick={() => void handleComplete(selected)}
                      leftIcon={<CheckCircle2 className="h-4 w-4" />}
                    >
                      Complete Consultation
                    </Button>
                  )}

                  {selected.meetingUrl && (
                    <a
                      href={selected.meetingUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-3.5 text-sm font-medium text-sky-700 hover:bg-sky-100"
                    >
                      <Video className="h-4 w-4" />
                      Join Meeting Room
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}

                  <Link
                    href={`${DOCTOR_ROUTES.prescriptions}?patientId=${encodeURIComponent(selected.patientId)}`}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <FileText className="h-4 w-4" />
                    Write Prescription
                  </Link>
                </div>

                {selected.mode === "video" &&
                  selected.status !== "completed" &&
                  doctorAppointmentsService.updateMeetingLink && (
                    <div className="space-y-2 rounded-xl border border-slate-200 p-4">
                      <label className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                        Virtual Meeting Room URL
                      </label>
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <div className="flex-1">
                          <Input
                            value={meetingDraft}
                            onChange={(e) => setMeetingDraft(e.target.value)}
                            placeholder="https://meet.healbytes.demo/room"
                            leftAddon={<Link2 className="h-4 w-4" />}
                          />
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          isLoading={busyAction === "link"}
                          onClick={() => void handleSaveMeetingLink()}
                        >
                          Save Link
                        </Button>
                      </div>
                    </div>
                  )}

                <div className="space-y-4 rounded-xl border border-slate-200 p-4">
                  <Input
                    label="Clinical Assessment / Impression"
                    value={assessmentDraft}
                    onChange={(e) => setAssessmentDraft(e.target.value)}
                    placeholder="e.g., Mild acute bronchitis, vital signs stable"
                  />

                  <Textarea
                    label="Consultation Notes & Follow-Up Plan"
                    rows={4}
                    value={notesDraft}
                    onChange={(e) => setNotesDraft(e.target.value)}
                    placeholder="Document examination findings, patient guidance, and follow-up timeline..."
                  />

                  {doctorAppointmentsService.updateConsultationNotes && (
                    <div className="flex justify-end">
                      <Button
                        type="button"
                        variant="outline"
                        isLoading={busyAction === "notes"}
                        onClick={() => void handleSaveNotes()}
                        leftIcon={<Save className="h-4 w-4" />}
                      >
                        Save Clinical Notes
                      </Button>
                    </div>
                  )}
                </div>
              </CardContent>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
