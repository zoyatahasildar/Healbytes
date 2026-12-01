import { apiClient } from "@/services/api/client";
import type { ApiResponse } from "@/types";

export const accountSecurityService = {
  async changePassword(
    payload: { currentPassword: string; newPassword: string },
    token: string
  ): Promise<ApiResponse<null>> {
    const res = await apiClient.post<{ success: boolean; message: string }>(
      "/auth/change-password",
      {
        current_password: payload.currentPassword,
        new_password: payload.newPassword,
      },
      { token }
    );
    return {
      success: Boolean(res?.success ?? true),
      message: res?.message || "Password updated successfully.",
      data: null,
    };
  },

  async forgotPassword(email: string): Promise<ApiResponse<null>> {
    const res = await apiClient.post<{ success: boolean; message: string }>(
      "/auth/forgot-password",
      { email: email.trim().toLowerCase() },
      { skipAuthRefresh: true }
    );
    return {
      success: Boolean(res?.success ?? true),
      message: res?.message,
      data: null,
    };
  },

  async resetPassword(payload: {
    token: string;
    newPassword: string;
  }): Promise<ApiResponse<null>> {
    const res = await apiClient.post<{ success: boolean; message: string }>(
      "/auth/reset-password",
      {
        token: payload.token.trim(),
        new_password: payload.newPassword,
      },
      { skipAuthRefresh: true }
    );
    return {
      success: Boolean(res?.success ?? true),
      message: res?.message || "Password reset successfully.",
      data: null,
    };
  },
};
