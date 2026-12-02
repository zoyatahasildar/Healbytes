"use client";

import * as React from "react";
import { AlertTriangle, Eye, FileText, Loader2, RefreshCw } from "lucide-react";
import { Alert, Button, Modal } from "@/components/ui";

export interface DocumentViewerPayload {
  blob: Blob;
  mimeType?: string;
  filename?: string;
}

export interface DocumentViewerModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  mimeTypeHint?: string;
  loadDocument: (signal: AbortSignal) => Promise<DocumentViewerPayload>;
}

function resolveDisplayKind(
  mimeType: string | undefined,
  filename: string | undefined
): "pdf" | "image" | "unsupported" {
  const lowerMime = (mimeType ?? "").toLowerCase();
  const lowerName = (filename ?? "").toLowerCase();
  if (lowerMime.includes("pdf") || lowerName.endsWith(".pdf")) {
    return "pdf";
  }
  if (
    lowerMime.startsWith("image/") ||
    /\.(png|jpe?g|webp|gif)$/i.test(lowerName)
  ) {
    return "image";
  }
  return "unsupported";
}

export function DocumentViewerModal({
  isOpen,
  onClose,
  title,
  subtitle,
  mimeTypeHint,
  loadDocument,
}: DocumentViewerModalProps) {
  const [objectUrl, setObjectUrl] = React.useState<string | null>(null);
  const [resolvedMime, setResolvedMime] = React.useState<string | undefined>(
    mimeTypeHint
  );
  const [resolvedName, setResolvedName] = React.useState<string | undefined>(
    undefined
  );
  const [isLoading, setIsLoading] = React.useState(isOpen);
  const [error, setError] = React.useState<string | null>(null);
  const [reloadSeq, setReloadSeq] = React.useState(0);

  const loadRef = React.useRef(loadDocument);
  React.useEffect(() => {
    loadRef.current = loadDocument;
  }, [loadDocument]);

  React.useEffect(() => {
    if (!isOpen) {
      return;
    }

    const controller = new AbortController();
    let createdUrl: string | null = null;
    let active = true;

    Promise.resolve()
      .then(() => {
        if (!active || controller.signal.aborted) return null;
        setIsLoading(true);
        setError(null);
        return loadRef.current(controller.signal);
      })
      .then((result) => {
        if (!result || !active || controller.signal.aborted) return;
        const nextMime = result.mimeType || result.blob.type || mimeTypeHint;
        const normalizedBlob =
          nextMime && result.blob.type !== nextMime
            ? new Blob([result.blob], { type: nextMime })
            : result.blob;
        createdUrl = URL.createObjectURL(normalizedBlob);
        setResolvedMime(nextMime);
        setResolvedName(result.filename);
        setObjectUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return createdUrl;
        });
      })
      .catch((err) => {
        if (!active || controller.signal.aborted) return;
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load secure document preview."
        );
      })
      .finally(() => {
        if (active && !controller.signal.aborted) {
          setIsLoading(false);
        }
      });

    return () => {
      active = false;
      controller.abort();
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [isOpen, mimeTypeHint, reloadSeq]);

  const kind = resolveDisplayKind(resolvedMime, resolvedName || title);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      description={subtitle || "Authorized clinical document preview"}
      size="xl"
      footer={
        <div className="flex w-full items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
            <Eye className="h-3.5 w-3.5 text-sky-600" aria-hidden="true" />
            Protected in-app preview
          </span>
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>
      }
    >
      {isLoading ? (
        <div className="flex min-h-[320px] flex-col items-center justify-center gap-3 text-center">
          <Loader2
            className="h-7 w-7 animate-spin text-sky-600"
            aria-hidden="true"
          />
          <div className="space-y-1">
            <p className="text-sm font-medium text-slate-800">
              Loading secure document preview...
            </p>
            <p className="text-xs text-slate-500">
              Verifying authorization and fetching encrypted file stream.
            </p>
          </div>
        </div>
      ) : error ? (
        <Alert variant="error" title="Document preview unavailable">
          <div className="space-y-3">
            <p>{error}</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setReloadSeq((n) => n + 1)}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            >
              Retry Preview
            </Button>
          </div>
        </Alert>
      ) : !objectUrl ? (
        <div className="flex min-h-[260px] flex-col items-center justify-center gap-2 text-center text-sm text-slate-500">
          <FileText className="h-7 w-7 text-slate-300" aria-hidden="true" />
          <p>Preparing document preview...</p>
        </div>
      ) : kind === "pdf" ? (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
          <iframe
            title={title}
            src={objectUrl}
            className="h-[65vh] w-full bg-white sm:h-[72vh]"
          />
        </div>
      ) : kind === "image" ? (
        <div className="flex max-h-[72vh] items-center justify-center overflow-auto rounded-xl border border-slate-200 bg-slate-950/5 p-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={objectUrl}
            alt={title}
            className="max-h-[66vh] w-auto max-w-full rounded-lg object-contain shadow-xs"
          />
        </div>
      ) : (
        <Alert variant="warning" title="Inline preview not supported">
          <span className="inline-flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              This document format ({resolvedMime || "unknown"}) cannot be
              rendered inline in the browser preview.
            </span>
          </span>
        </Alert>
      )}
    </Modal>
  );
}
