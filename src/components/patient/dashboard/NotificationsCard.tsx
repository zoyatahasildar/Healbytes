import { Bell, Check, CheckCheck, RefreshCw } from "lucide-react";
import { cn } from "@/lib/cn";
import {
  countUnreadNotifications,
  formatDateOnlyConsistent,
} from "@/lib/patient-dashboard.helpers";
import type {
  PatientDashboardSectionResult,
  PatientNotification,
} from "@/types";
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

export interface NotificationsCardProps {
  section: PatientDashboardSectionResult<PatientNotification[]> | null;
  isLoading: boolean;
  busyNotificationId: number | null;
  isMarkingAll: boolean;
  mutationError: string | null;
  onMarkAsRead: (notificationId: number) => void;
  onMarkAllAsRead: () => void;
  onRetry?: () => void;
}

export function NotificationsCard({
  section,
  isLoading,
  busyNotificationId,
  isMarkingAll,
  mutationError,
  onMarkAsRead,
  onMarkAllAsRead,
  onRetry,
}: NotificationsCardProps) {
  const notifications =
    section?.status === "fulfilled"
      ? [...section.data]
          .sort((a, b) => {
            const aTime = Date.parse(a.createdAt);
            const bTime = Date.parse(b.createdAt);
            if (!Number.isNaN(aTime) && !Number.isNaN(bTime) && aTime !== bTime) {
              return bTime - aTime;
            }
            return b.id - a.id;
          })
          .slice(0, 6)
      : [];

  const unreadCount =
    section?.status === "fulfilled"
      ? countUnreadNotifications(section.data)
      : 0;

  return (
    <Card>
      <CardHeader>
        <div>
          <div className="flex items-center gap-2">
            <CardTitle>Notifications</CardTitle>
            {section?.status === "fulfilled" && unreadCount > 0 && (
              <Badge variant="primary" dot>
                {unreadCount} unread
              </Badge>
            )}
          </div>
          <CardDescription>
            Appointment approvals, prescriptions, and payment updates
          </CardDescription>
        </div>

        {section?.status === "fulfilled" && unreadCount > 0 && (
          <Button
            size="sm"
            variant="outline"
            isLoading={isMarkingAll}
            disabled={busyNotificationId !== null}
            onClick={onMarkAllAsRead}
            leftIcon={<CheckCheck className="h-3.5 w-3.5" />}
          >
            Mark all read
          </Button>
        )}
      </CardHeader>

      <CardContent className="space-y-3">
        {mutationError && (
          <Alert variant="error" title="Notification update failed">
            {mutationError}
          </Alert>
        )}

        {isLoading && !section ? (
          <div className="space-y-3" aria-label="Loading notifications">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div
                key={idx}
                className="animate-pulse rounded-xl border border-slate-100 p-3.5"
              >
                <div className="h-4 w-40 rounded bg-slate-200" />
                <div className="mt-2 h-3 w-full rounded bg-slate-100" />
              </div>
            ))}
          </div>
        ) : section?.status === "rejected" ? (
          <Alert variant="error" title="Unable to load notifications">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <span>{section.error.message}</span>
              {onRetry && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={onRetry}
                  leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                >
                  Retry
                </Button>
              )}
            </div>
          </Alert>
        ) : notifications.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-4 py-8 text-center">
            <Bell className="h-8 w-8 text-slate-300" aria-hidden="true" />
            <p className="mt-2 text-sm font-medium text-slate-700">
              No notifications yet
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Updates about appointments, prescriptions, and payments will
              appear here.
            </p>
          </div>
        ) : (
          <ul className="space-y-2.5">
            {notifications.map((notification) => {
              const isBusy = busyNotificationId === notification.id;
              return (
                <li
                  key={notification.id}
                  className={cn(
                    "flex flex-col justify-between gap-2.5 rounded-xl border p-3.5 transition-colors sm:flex-row sm:items-start",
                    notification.isRead
                      ? "border-slate-200/80 bg-slate-50/40"
                      : "border-sky-200 bg-sky-50/50"
                  )}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {!notification.isRead && (
                        <span
                          className="h-2 w-2 shrink-0 rounded-full bg-sky-600"
                          aria-label="Unread notification"
                        />
                      )}
                      <p className="text-sm font-semibold text-slate-900">
                        {notification.title}
                      </p>
                      <span className="text-xs text-slate-400">
                        {formatDateOnlyConsistent(notification.createdAt, {
                          includeYear: true,
                        })}
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed text-slate-600">
                      {notification.message}
                    </p>
                  </div>

                  {!notification.isRead && (
                    <Button
                      size="sm"
                      variant="ghost"
                      isLoading={isBusy}
                      disabled={isMarkingAll || busyNotificationId !== null}
                      onClick={() => onMarkAsRead(notification.id)}
                      leftIcon={<Check className="h-3.5 w-3.5" />}
                      aria-label={`Mark "${notification.title}" as read`}
                      className="shrink-0 self-start text-sky-700 hover:bg-sky-100/70 hover:text-sky-800"
                    >
                      Mark read
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
