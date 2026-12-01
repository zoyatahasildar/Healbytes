"use client";

import * as React from "react";
import { KeyRound, Lock, ShieldCheck } from "lucide-react";
import { env } from "@/lib/env";
import { validatePasswordStrength } from "@/lib/validators";
import { accountSecurityService } from "@/services";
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
  PasswordInput,
} from "@/components/ui";

export interface AccountSettingsWorkspaceProps {
  token: string | null;
  email: string;
  fullName: string;
  roleLabel: "Doctor" | "Patient";
}

export function AccountSettingsWorkspace({
  token,
  email,
  fullName,
  roleLabel,
}: AccountSettingsWorkspaceProps) {
  const [currentPassword, setCurrentPassword] = React.useState("");
  const [newPassword, setNewPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState<string | null>(null);
  const [isSaving, setIsSaving] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!currentPassword) {
      setError("Enter your current password.");
      return;
    }
    const strengthErr = validatePasswordStrength(newPassword);
    if (strengthErr) {
      setError(strengthErr);
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("New passwords do not match.");
      return;
    }
    if (!token) {
      setError("Active authentication session is required.");
      return;
    }

    if (env.useMockAuth) {
      setSuccess("Password update simulated cleanly in mock mode.");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      return;
    }

    setIsSaving(true);
    try {
      const res = await accountSecurityService.changePassword(
        { currentPassword, newPassword },
        token
      );
      setSuccess(res.message || "Your password has been updated.");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to update your password right now."
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Account & Security Settings"
        description={`Manage authentication security and session details for your ${roleLabel.toLowerCase()} account.`}
      />

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader>
            <div>
              <CardTitle>Account Summary</CardTitle>
              <CardDescription>Verified HealBytes credentials</CardDescription>
            </div>
            <Badge variant="teal" dot>
              {roleLabel}
            </Badge>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <span className="text-slate-500">Account Holder</span>
              <span className="font-semibold text-slate-900">{fullName}</span>
            </div>
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <span className="text-slate-500">Email Address</span>
              <span className="font-medium text-slate-900">{email}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Auth Session Mode</span>
              <Badge variant={env.useMockAuth ? "warning" : "success"}>
                {env.useMockAuth ? "Mock Development" : "Live JWT Session"}
              </Badge>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs text-slate-600">
              <div className="flex items-center gap-2 font-semibold text-slate-800">
                <ShieldCheck className="h-4 w-4 text-teal-600" />
                Role-Isolated Security
              </div>
              <p className="mt-1 leading-relaxed">
                Your session token is isolated to the {roleLabel.toLowerCase()}{" "}
                portal and audited on clinical record access and credential
                changes.
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader>
            <div>
              <CardTitle>Change Password</CardTitle>
              <CardDescription>
                Update your sign-in password. Minimum 8 characters with letters
                and numbers.
              </CardDescription>
            </div>
            <KeyRound className="h-5 w-5 text-sky-600" />
          </CardHeader>
          <CardContent>
            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
              {error && (
                <Alert variant="error" title="Password update failed">
                  {error}
                </Alert>
              )}
              {success && (
                <Alert variant="success" title="Password updated">
                  {success}
                </Alert>
              )}

              <PasswordInput
                label="Current Password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
                disabled={isSaving}
              />

              <PasswordInput
                label="New Password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                disabled={isSaving}
              />

              <PasswordInput
                label="Confirm New Password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                disabled={isSaving}
              />

              <div className="flex justify-end">
                <Button
                  type="submit"
                  variant="primary"
                  isLoading={isSaving}
                  leftIcon={<Lock className="h-4 w-4" />}
                >
                  Update Password
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
