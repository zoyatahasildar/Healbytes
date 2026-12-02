"use client";

import * as React from "react";
import {
  Bell,
  CalendarCheck,
  CheckCheck,
  CreditCard,
  FileText,
  FolderHeart,
  Loader2,
  MessageSquare,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { formatDateTime } from "@/lib/formatters";
import { usePortalNotifications } from "@/context";
import {
  notificationsService,
  type PlatformNotification,
} from "@/services/notifications/notifications.service";
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui";
import { PageHeader } from "@/components/layout";

export interface NotificationsWorkspaceProps {
  token: string | null;
  portalLabel: "Doctor" | "Patient";
}

function getNotificationMeta(type: string): {
  label: string;
  variant: "primary" | "teal" | "warning" | "success" | "neutral";
  Icon: React.ComponentType<{ className?: string }>;
} {
  const upper = type.toUpperCase();
  if (upper.includes("APPOINTMENT") || upper.includes("CONSULTATION")) {
    return { label: "Appointment", variant: "primary", Icon: CalendarCheck };
  }
  if (upper.includes("PRESCRIPTION")) {
    return { label: "Prescription", variant: "teal", Icon: FileText };
  }
  if (upper.includes("MEDICAL_RECORD")) {
    return { label: "Medical Record", variant: "warning", Icon: FolderHeart };
  }
  if (upper.includes("PAYMENT")) {
    return { label: "Payment", variant: "success", Icon: CreditCard };
  }
  if (upper.includes("MESSAGE")) {
    return { label: "Message", variant: "primary", Icon: MessageSquare };
  }
  return { label: "System", variant: "neutral", Icon: Bell };
}

export function NotificationsWorkspace({
  token,
  portalLabel,
}: NotificationsWorkspaceProps) {
  const portalCtx = usePortalNotifications();
  const [localItems, setLocalItems] = React.useState<PlatformNotification[]>([]);
  const [filter, setFilter] = React.useState<"all" | "unread">("all");
  const [localLoading, setLocalLoading] = React.useState(!portalCtx);
  const [error, setError] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<string | null>(null);
  const [busyId, setBusyId] = React.useState<number | null>(null);
  const [isMarkingAll, setIsMarkingAll] = React.useState(false);

  const items = portalCtx ? portalCtx.notifications : localItems;
  const isLoading = portalCtx ? portalCtx.isLoading && items.length === 0 : localLoading;

  const loadNotifications = React.useCallback(async () => {
    setError(null);
    if (portalCtx) {
      await portalCtx.refreshNotifications();
      return;
    }
    setLocalLoading(true);
    try {
      const res = await notificationsService.listNotifications(token);
      setLocalItems(res.data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load notifications right now."
      );
    } finally {
      setLocalLoading(false);
    }
  }, [portalCtx, token]);

  React.useEffect(() => {
    if (portalCtx) return;
    let active = true;
    async function hydrate() {
      try {
        const res = await notificationsService.listNotifications(token);
        if (!active) return;
        setLocalItems(res.data);
        setError(null);
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load notifications right now."
        );
      } finally {
        if (active) setLocalLoading(false);
      }
    }
    void hydrate();
    return () => {
      active = false;
    };
  }, [portalCtx, token]);

  const unreadCount = React.useMemo(
    () => items.filter((n) => !n.isRead).length,
    [items]
  );

  const visibleItems = React.useMemo(
    () => (filter === "unread" ? items.filter((n) => !n.isRead) : items),
    [filter, items]
  );

  const handleMarkRead = async (id: number) => {
    setBusyId(id);
    setError(null);
    try {
      if (portalCtx) {
        await portalCtx.markAsRead(id);
      } else {
        const res = await notificationsService.markAsRead(id, token);
        setLocalItems((prev) => prev.map((n) => (n.id === id ? res.data : n)));
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update notification."
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkAllRead = async () => {
    setIsMarkingAll(true);
    setError(null);
    try {
      if (portalCtx) {
        const msg = await portalCtx.markAllAsRead();
        setFeedback(msg || "All notifications marked as read.");
      } else {
        const res = await notificationsService.markAllAsRead(token);
        setLocalItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
        setFeedback(res.data.message);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to mark all notifications as read."
      );
    } finally {
      setIsMarkingAll(false);
    }
  };

  const handleDelete = async (id: number) => {
    setBusyId(id);
    setError(null);
    try {
      if (portalCtx) {
        await portalCtx.deleteNotification(id);
      } else {
        await notificationsService.deleteNotification(id, token);
        setLocalItems((prev) => prev.filter((n) => n.id !== id));
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to delete notification."
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notifications"
        description={`Stay updated on ${portalLabel.toLowerCase()} appointments, prescriptions, medical records, messages, and payments.`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void loadNotifications()}
              disabled={isLoading}
              leftIcon={<RefreshCw className="h-4 w-4" />}
            >
              Refresh
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={unreadCount === 0 || isMarkingAll}
              isLoading={isMarkingAll}
              onClick={() => void handleMarkAllRead()}
              leftIcon={<CheckCheck className="h-4 w-4" />}
            >
              Mark All Read ({unreadCount})
            </Button>
          </div>
        }
      />

      {error && (
        <Alert variant="error" title="Notification update error">
          {error}
        </Alert>
      )}

      {feedback && (
        <Alert variant="success" title="Updated">
          {feedback}
        </Alert>
      )}

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Activity Feed</CardTitle>
            <CardDescription>
              {unreadCount} unread of {items.length} total notifications
            </CardDescription>
          </div>
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1">
            <button
              type="button"
              onClick={() => setFilter("all")}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                filter === "all"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              All ({items.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter("unread")}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                filter === "unread"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Unread ({unreadCount})
            </button>
          </div>
        </CardHeader>

        <CardContent>
          {isLoading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-sky-600" />
              Loading notifications...
            </div>
          ) : visibleItems.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-6 py-12 text-center">
              <Bell className="mx-auto h-6 w-6 text-slate-400" />
              <p className="mt-2 text-sm font-medium text-slate-800">
                {filter === "unread"
                  ? "No unread notifications"
                  : "No notifications yet"}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Alerts appear automatically when appointments, prescriptions,
                records, messages, or payments change.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {visibleItems.map((item) => {
                const meta = getNotificationMeta(item.notificationType);
                const Icon = meta.Icon;
                const isBusy = busyId === item.id;

                return (
                  <div
                    key={item.id}
                    className={`flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:justify-between ${
                      !item.isRead ? "bg-sky-50/40 -mx-4 px-4 rounded-xl" : ""
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-sky-700">
                        <Icon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="text-sm font-semibold text-slate-900">
                            {item.title}
                          </h4>
                          <Badge variant={meta.variant}>{meta.label}</Badge>
                          {!item.isRead && (
                            <Badge variant="primary" dot>
                              Unread
                            </Badge>
                          )}
                        </div>
                        <p className="text-sm text-slate-600">{item.message}</p>
                        <p className="text-xs text-slate-400">
                          {formatDateTime(item.createdAt)}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      {!item.isRead && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          isLoading={isBusy}
                          onClick={() => void handleMarkRead(item.id)}
                        >
                          Mark Read
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={isBusy}
                        aria-label={`Delete notification ${item.title}`}
                        className="text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        onClick={() => void handleDelete(item.id)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
