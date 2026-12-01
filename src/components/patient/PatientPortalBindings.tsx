"use client";

import * as React from "react";
import { usePatientAuth } from "@/hooks";
import { AccountSettingsWorkspace } from "@/components/shared/AccountSettingsWorkspace";
import { MessagesWorkspace } from "@/components/shared/MessagesWorkspace";
import { NotificationsWorkspace } from "@/components/shared/NotificationsWorkspace";

export function PatientNotificationsWorkspace() {
  const { accessToken } = usePatientAuth();
  return <NotificationsWorkspace token={accessToken} portalLabel="Patient" />;
}

export function PatientMessagesWorkspace() {
  const { accessToken, user } = usePatientAuth();
  const parsedId = user?.id != null ? Number(user.id) : null;
  return (
    <MessagesWorkspace
      token={accessToken}
      currentUserId={Number.isFinite(parsedId) ? parsedId : null}
      portalLabel="Patient"
    />
  );
}

export function PatientSettingsWorkspace() {
  const { accessToken, user } = usePatientAuth();
  return (
    <AccountSettingsWorkspace
      token={accessToken}
      email={user?.email ?? ""}
      fullName={user?.fullName ?? "Patient"}
      roleLabel="Patient"
    />
  );
}
