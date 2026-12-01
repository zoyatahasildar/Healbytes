"use client";

import * as React from "react";
import { useAuth } from "@/hooks";
import { AccountSettingsWorkspace } from "@/components/shared/AccountSettingsWorkspace";
import { MessagesWorkspace } from "@/components/shared/MessagesWorkspace";
import { NotificationsWorkspace } from "@/components/shared/NotificationsWorkspace";

export function DoctorNotificationsWorkspace() {
  const { token } = useAuth();
  return <NotificationsWorkspace token={token} portalLabel="Doctor" />;
}

export function DoctorMessagesWorkspace() {
  const { token, doctor } = useAuth();
  const parsedId = doctor?.id ? Number(doctor.id) : null;
  return (
    <MessagesWorkspace
      token={token}
      currentUserId={Number.isFinite(parsedId) ? parsedId : null}
      portalLabel="Doctor"
    />
  );
}

export function DoctorSettingsWorkspace() {
  const { token, doctor } = useAuth();
  return (
    <AccountSettingsWorkspace
      token={token}
      email={doctor?.email ?? ""}
      fullName={doctor?.fullName ? `Dr. ${doctor.fullName}` : "Doctor"}
      roleLabel="Doctor"
    />
  );
}
