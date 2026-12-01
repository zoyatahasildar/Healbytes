"use client";

import * as React from "react";
import {
  PatientAuthContext,
  type PatientAuthContextValue,
} from "@/context/PatientAuthContext";

/**
 * Accesses the active HealBytes patient authentication state and actions.
 */
export function usePatientAuth(): PatientAuthContextValue {
  const context = React.useContext(PatientAuthContext);
  if (!context) {
    throw new Error(
      "usePatientAuth must be used within a PatientAuthProvider."
    );
  }
  return context;
}
