import { env } from "@/lib/env";
import { ApiClientError, apiClient } from "@/services/api/client";
import type { ApiResponse } from "@/types";

export interface PlatformStoredFile {
  id: number;
  uploadedBy: number;
  originalFilename: string;
  fileUrl: string;
  fileType: string;
  fileSize: number;
  appointmentId: number | null;
  createdAt: string;
}

export interface PlatformMedicalRecord {
  id: number;
  patientId: number;
  uploadedBy: number;
  appointmentId: number | null;
  title: string;
  category: string;
  sourceFacility: string | null;
  description: string | null;
  fileUrl: string;
  fileType: string;
  fileSize: number;
  createdAt: string;
}

interface BackendStoredFileDto {
  id: number;
  uploaded_by: number;
  original_filename: string;
  file_url: string;
  file_type: string;
  file_size: number;
  appointment_id?: number | null;
  created_at: string;
}

interface BackendMedicalRecordDto {
  id: number;
  patient_id: number;
  uploaded_by: number;
  appointment_id?: number | null;
  title: string;
  category?: string;
  source_facility?: string | null;
  description?: string | null;
  file_url: string;
  file_type: string;
  file_size: number;
  created_at: string;
}

function mapRecord(raw: BackendMedicalRecordDto): PlatformMedicalRecord {
  return {
    id: raw.id,
    patientId: raw.patient_id,
    uploadedBy: raw.uploaded_by,
    appointmentId: raw.appointment_id ?? null,
    title: raw.title,
    category: raw.category || "other",
    sourceFacility: raw.source_facility ?? null,
    description: raw.description ?? null,
    fileUrl: raw.file_url,
    fileType: raw.file_type,
    fileSize: raw.file_size,
    createdAt: raw.created_at,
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

function resolveApiUrl(fileUrlOrPath: string): string {
  if (/^https?:\/\//i.test(fileUrlOrPath)) return fileUrlOrPath;
  const origin = env.apiBaseUrl.replace(/\/api\/v1\/?$/i, "").replace(/\/+$/, "");
  if (fileUrlOrPath.startsWith("/api/v1")) {
    return `${origin}${fileUrlOrPath}`;
  }
  const base = env.apiBaseUrl.replace(/\/+$/, "");
  return `${base}${fileUrlOrPath.startsWith("/") ? "" : "/"}${fileUrlOrPath}`;
}

function appendInlineQuery(url: string): string {
  return url.includes("?") ? `${url}&inline=true` : `${url}?inline=true`;
}

export const medicalRecordsService = {
  async uploadFile(
    file: File,
    appointmentId?: number,
    token?: string | null
  ): Promise<ApiResponse<PlatformStoredFile>> {
    if (env.useMockAuth) {
      return {
        success: true,
        data: {
          id: Date.now(),
          uploadedBy: 1,
          originalFilename: file.name,
          fileUrl: `/api/v1/files/${Date.now()}`,
          fileType: file.type || "application/pdf",
          fileSize: file.size || 1024,
          appointmentId: appointmentId ?? null,
          createdAt: new Date().toISOString(),
        },
      };
    }

    const activeToken = requireToken(token);
    const formData = new FormData();
    formData.append("file", file);
    if (appointmentId !== undefined) {
      formData.append("appointment_id", String(appointmentId));
    }

    const raw = await apiClient.post<BackendStoredFileDto>(
      "/files/upload",
      formData,
      { token: activeToken }
    );

    return {
      success: true,
      data: {
        id: raw.id,
        uploadedBy: raw.uploaded_by,
        originalFilename: raw.original_filename,
        fileUrl: raw.file_url,
        fileType: raw.file_type,
        fileSize: raw.file_size,
        appointmentId: raw.appointment_id ?? null,
        createdAt: raw.created_at,
      },
    };
  },

  async createRecord(
    payload: {
      patientId?: number;
      appointmentId?: number;
      title: string;
      category?: string;
      sourceFacility?: string;
      description?: string;
      fileUrl: string;
      fileType: string;
      fileSize: number;
    },
    token?: string | null
  ): Promise<ApiResponse<PlatformMedicalRecord>> {
    if (env.useMockAuth) {
      return {
        success: true,
        data: {
          id: Date.now(),
          patientId: payload.patientId ?? 1,
          uploadedBy: 1,
          appointmentId: payload.appointmentId ?? null,
          title: payload.title,
          category: payload.category ?? "other",
          sourceFacility: payload.sourceFacility ?? null,
          description: payload.description ?? null,
          fileUrl: payload.fileUrl,
          fileType: payload.fileType,
          fileSize: payload.fileSize,
          createdAt: new Date().toISOString(),
        },
      };
    }

    const activeToken = requireToken(token);
    const raw = await apiClient.post<BackendMedicalRecordDto>(
      "/medical-records",
      {
        patient_id: payload.patientId,
        appointment_id: payload.appointmentId,
        title: payload.title.trim(),
        category: payload.category || "other",
        source_facility: payload.sourceFacility?.trim() || undefined,
        description: payload.description?.trim() || undefined,
        file_url: payload.fileUrl,
        file_type: payload.fileType,
        file_size: payload.fileSize,
      },
      { token: activeToken }
    );
    return { success: true, data: mapRecord(raw) };
  },

  async listMyRecords(
    token?: string | null
  ): Promise<ApiResponse<PlatformMedicalRecord[]>> {
    if (env.useMockAuth) {
      return { success: true, data: [] };
    }
    const activeToken = requireToken(token);
    const raw = await apiClient.get<BackendMedicalRecordDto[]>(
      "/medical-records/my",
      { token: activeToken }
    );
    return { success: true, data: (raw ?? []).map(mapRecord) };
  },

  async listPatientRecordsForDoctor(
    patientId: number,
    token?: string | null
  ): Promise<ApiResponse<PlatformMedicalRecord[]>> {
    if (env.useMockAuth) {
      return { success: true, data: [] };
    }
    const activeToken = requireToken(token);
    const raw = await apiClient.get<BackendMedicalRecordDto[]>(
      `/medical-records/patient/${encodeURIComponent(String(patientId))}`,
      { token: activeToken }
    );
    return { success: true, data: (raw ?? []).map(mapRecord) };
  },

  async fetchFileBlob(
    fileUrlOrPath: string,
    token?: string | null,
    signal?: AbortSignal
  ): Promise<{ blob: Blob; mimeType: string; filename?: string }> {
    if (!fileUrlOrPath || fileUrlOrPath.includes("demo-placeholder")) {
      throw new ApiClientError(
        {
          message:
            "This sample demo record does not have an attached file uploaded yet.",
          code: "DEMO_PLACEHOLDER_FILE",
          statusCode: 404,
        },
        404
      );
    }

    const activeToken = requireToken(token);
    const res = await fetch(appendInlineQuery(resolveApiUrl(fileUrlOrPath)), {
      method: "GET",
      headers: { Authorization: `Bearer ${activeToken}` },
      credentials: "include",
      signal,
    });
    if (!res.ok) {
      let detail = "Unable to load document from HealBytes server.";
      if (res.status === 403) {
        detail = "You are not authorized to view this medical document.";
      } else if (res.status === 404) {
        detail = "Document file could not be found on the server.";
      }
      throw new ApiClientError(
        {
          message: detail,
          code: `HTTP_${res.status}`,
          statusCode: res.status,
        },
        res.status
      );
    }
    const blob = await res.blob();
    const mimeType =
      res.headers.get("content-type")?.split(";")[0]?.trim() ||
      blob.type ||
      "application/pdf";
    const disp = res.headers.get("content-disposition") || "";
    const match = /filename="?([^";]+)"?/i.exec(disp);
    return {
      blob,
      mimeType,
      filename: match?.[1],
    };
  },

  async downloadFile(
    fileUrlOrPath: string,
    suggestedName: string,
    token?: string | null
  ): Promise<void> {
    const { blob } = await this.fetchFileBlob(fileUrlOrPath, token);
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = suggestedName || "healbytes-document";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  },
};
