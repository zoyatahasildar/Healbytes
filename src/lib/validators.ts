import { PATIENT_PROFILE_LIMITS } from "@/constants/patient-profile";

export type ValidationErrors<T extends string> = Partial<Record<T, string>>;

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^\+?[\d\s()-]{10,18}$/;

export function isValidEmail(email: string): boolean {
  return EMAIL_REGEX.test(email.trim());
}

export function isValidPhoneNumber(phone: string): boolean {
  const trimmed = phone.trim();
  if (!PHONE_REGEX.test(trimmed)) return false;
  const digitCount = trimmed.replace(/\D/g, "").length;
  return digitCount >= 10 && digitCount <= 15;
}

export function validatePasswordStrength(password: string): string | null {
  if (!password) return "Password is required.";
  if (password.length < 8) {
    return "Password must be at least 8 characters long.";
  }
  if (!/[A-Z]/.test(password)) {
    return "Password must include at least one uppercase letter.";
  }
  if (!/[a-z]/.test(password)) {
    return "Password must include at least one lowercase letter.";
  }
  if (!/\d/.test(password)) {
    return "Password must include at least one number.";
  }
  return null;
}

interface ClinicalFieldValues {
  specialization: string;
  qualifications: string;
  yearsOfExperience: string;
  consultationFee: string;
  bio: string;
}

type ClinicalFieldKey = keyof ClinicalFieldValues;

function validateClinicalFields(
  values: ClinicalFieldValues
): ValidationErrors<ClinicalFieldKey> {
  const errors: ValidationErrors<ClinicalFieldKey> = {};

  if (!values.specialization.trim()) {
    errors.specialization = "Please select your medical specialization.";
  }

  if (!values.qualifications.trim()) {
    errors.qualifications = "Qualifications are required (e.g., MBBS, MD).";
  } else if (values.qualifications.trim().length < 2) {
    errors.qualifications = "Enter valid medical qualifications.";
  }

  const experience = Number(values.yearsOfExperience);
  if (values.yearsOfExperience.trim() === "") {
    errors.yearsOfExperience = "Years of experience is required.";
  } else if (
    Number.isNaN(experience) ||
    !Number.isInteger(experience) ||
    experience < 0 ||
    experience > 65
  ) {
    errors.yearsOfExperience =
      "Enter a valid whole number between 0 and 65 years.";
  }

  const fee = Number(values.consultationFee);
  if (values.consultationFee.trim() === "") {
    errors.consultationFee = "Consultation fee is required.";
  } else if (Number.isNaN(fee) || fee < 0 || fee > 10000) {
    errors.consultationFee = "Enter a valid consultation fee (0 to 10,000).";
  }

  const bioLength = values.bio.trim().length;
  if (!bioLength) {
    errors.bio = "Professional biography is required.";
  } else if (bioLength < 20) {
    errors.bio =
      "Professional biography must be at least 20 characters long.";
  } else if (bioLength > 1000) {
    errors.bio = "Professional biography must not exceed 1,000 characters.";
  }

  return errors;
}

function validateLoginCredentials(values: {
  email: string;
  password: string;
}): ValidationErrors<"email" | "password"> {
  const errors: ValidationErrors<"email" | "password"> = {};

  if (!values.email.trim()) {
    errors.email = "Email address is required.";
  } else if (!isValidEmail(values.email)) {
    errors.email = "Enter a valid email address.";
  }

  if (!values.password) {
    errors.password = "Password is required.";
  }

  return errors;
}

export interface DoctorLoginFormValues {
  email: string;
  password: string;
  rememberMe: boolean;
}

export function validateDoctorLoginForm(
  values: DoctorLoginFormValues
): ValidationErrors<"email" | "password"> {
  return validateLoginCredentials(values);
}

export interface PatientLoginFormValues {
  email: string;
  password: string;
  rememberMe: boolean;
}

export function validatePatientLoginForm(
  values: PatientLoginFormValues
): ValidationErrors<"email" | "password"> {
  return validateLoginCredentials(values);
}

export interface DoctorRegisterFormValues {
  fullName: string;
  email: string;
  phoneNumber: string;
  password: string;
  confirmPassword: string;
  specialization: string;
  qualifications: string;
  yearsOfExperience: string;
  consultationFee: string;
  bio: string;
}

export type DoctorRegisterField = keyof DoctorRegisterFormValues;

export function validateDoctorRegisterForm(
  values: DoctorRegisterFormValues
): ValidationErrors<DoctorRegisterField> {
  const errors: ValidationErrors<DoctorRegisterField> = {};

  if (!values.fullName.trim()) {
    errors.fullName = "Full name is required.";
  } else if (values.fullName.trim().length < 3) {
    errors.fullName = "Full name must be at least 3 characters.";
  }

  if (!values.email.trim()) {
    errors.email = "Email address is required.";
  } else if (!isValidEmail(values.email)) {
    errors.email = "Enter a valid email address.";
  }

  if (!values.phoneNumber.trim()) {
    errors.phoneNumber = "Phone number is required.";
  } else if (!isValidPhoneNumber(values.phoneNumber)) {
    errors.phoneNumber = "Enter a valid phone number (10 to 15 digits).";
  }

  const passwordError = validatePasswordStrength(values.password);
  if (passwordError) {
    errors.password = passwordError;
  }

  if (!values.confirmPassword) {
    errors.confirmPassword = "Please confirm your password.";
  } else if (values.confirmPassword !== values.password) {
    errors.confirmPassword = "Passwords do not match.";
  }

  return {
    ...errors,
    ...validateClinicalFields(values),
  };
}

export function validateForgotPasswordForm(
  email: string
): ValidationErrors<"email"> {
  const errors: ValidationErrors<"email"> = {};

  if (!email.trim()) {
    errors.email = "Email address is required.";
  } else if (!isValidEmail(email)) {
    errors.email = "Enter a valid email address.";
  }

  return errors;
}

export interface DoctorProfileSetupFormValues {
  specialization: string;
  qualifications: string;
  yearsOfExperience: string;
  consultationFee: string;
  bio: string;
  licenseNumber: string;
  hospitalAffiliation: string;
}

export type DoctorProfileSetupField = keyof DoctorProfileSetupFormValues;

export function validateProfileSetupForm(
  values: DoctorProfileSetupFormValues
): ValidationErrors<DoctorProfileSetupField> {
  const errors: ValidationErrors<DoctorProfileSetupField> =
    validateClinicalFields(values);

  if (!values.licenseNumber.trim()) {
    errors.licenseNumber = "Medical license number is required.";
  } else if (values.licenseNumber.trim().length < 4) {
    errors.licenseNumber = "Enter a valid medical license number.";
  }

  return errors;
}

export interface DoctorProfileUpdateFormValues {
  fullName: string;
  phoneNumber: string;
  specialization: string;
  qualifications: string;
  licenseNumber: string;
  hospitalAffiliation: string;
  yearsOfExperience: string;
  consultationFee: string;
  bio: string;
}

export type DoctorProfileUpdateField = keyof DoctorProfileUpdateFormValues;

export interface DoctorProfileUpdateValidationOptions {
  requireLicenseNumber?: boolean;
}

export function validateDoctorProfileUpdateForm(
  values: DoctorProfileUpdateFormValues,
  options?: DoctorProfileUpdateValidationOptions
): ValidationErrors<DoctorProfileUpdateField> {
  const errors: ValidationErrors<DoctorProfileUpdateField> = {};

  if (!values.fullName.trim()) {
    errors.fullName = "Full name is required.";
  } else if (values.fullName.trim().length < 3) {
    errors.fullName = "Full name must be at least 3 characters.";
  }

  if (!values.phoneNumber.trim()) {
    errors.phoneNumber = "Phone number is required.";
  } else if (!isValidPhoneNumber(values.phoneNumber)) {
    errors.phoneNumber = "Enter a valid phone number (10 to 15 digits).";
  }

  const requireLicense = options?.requireLicenseNumber ?? true;
  if (!requireLicense) {
    return {
      ...errors,
      ...validateClinicalFields({
        specialization: values.specialization,
        qualifications: values.qualifications,
        yearsOfExperience: values.yearsOfExperience,
        consultationFee: values.consultationFee,
        bio: values.bio,
      }),
    };
  }

  return {
    ...errors,
    ...validateProfileSetupForm({
      specialization: values.specialization,
      qualifications: values.qualifications,
      yearsOfExperience: values.yearsOfExperience,
      consultationFee: values.consultationFee,
      bio: values.bio,
      licenseNumber: values.licenseNumber,
      hospitalAffiliation: values.hospitalAffiliation,
    }),
  };
}

export interface PatientRegisterFormValues {
  fullName: string;
  email: string;
  phoneNumber: string;
  password: string;
  confirmPassword: string;
  dateOfBirth: string;
  gender: string;
  bloodGroup: string;
  address: string;
  emergencyContact: string;
}

export type PatientRegisterField = keyof PatientRegisterFormValues;

export interface PatientProfileFormValues {
  fullName: string;
  phoneNumber: string;
  dateOfBirth: string;
  gender: string;
  bloodGroup: string;
  address: string;
  emergencyContact: string;
  medicalNotes: string;
}

export type PatientProfileField = keyof PatientProfileFormValues;

export interface ValidatePatientProfileOptions {
  hasExistingDateOfBirth?: boolean;
  referenceDate?: Date;
}

export function isValidPastOrTodayDate(
  dateStr: string,
  referenceDate: Date = new Date()
): boolean {
  const trimmed = dateStr.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return false;
  const [year, month, day] = trimmed.split("-").map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    return false;
  }
  const todayUtc = Date.UTC(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );
  return parsed.getTime() <= todayUtc;
}

interface SharedPatientProfileFieldValues {
  fullName: string;
  phoneNumber: string;
  dateOfBirth: string;
  gender: string;
  bloodGroup: string;
  address: string;
  emergencyContact: string;
}

type SharedPatientProfileField = keyof SharedPatientProfileFieldValues;

function validateSharedPatientProfileFields(
  values: SharedPatientProfileFieldValues,
  options: ValidatePatientProfileOptions = {}
): ValidationErrors<SharedPatientProfileField> {
  const errors: ValidationErrors<SharedPatientProfileField> = {};

  const trimmedName = values.fullName.trim();
  if (!trimmedName) {
    errors.fullName = "Full name is required.";
  } else if (trimmedName.length < PATIENT_PROFILE_LIMITS.fullNameMin) {
    errors.fullName = `Full name must be at least ${PATIENT_PROFILE_LIMITS.fullNameMin} characters.`;
  } else if (trimmedName.length > PATIENT_PROFILE_LIMITS.fullNameMax) {
    errors.fullName = `Full name must not exceed ${PATIENT_PROFILE_LIMITS.fullNameMax} characters.`;
  }

  const trimmedPhone = values.phoneNumber.trim();
  if (!trimmedPhone) {
    errors.phoneNumber = "Phone number is required.";
  } else if (trimmedPhone.length > PATIENT_PROFILE_LIMITS.phoneMax) {
    errors.phoneNumber = `Phone number must not exceed ${PATIENT_PROFILE_LIMITS.phoneMax} characters.`;
  } else if (!isValidPhoneNumber(trimmedPhone)) {
    errors.phoneNumber = "Enter a valid phone number (10 to 15 digits).";
  }

  const dob = values.dateOfBirth.trim();
  if (!dob && options.hasExistingDateOfBirth) {
    errors.dateOfBirth = "Date of birth cannot be cleared once set.";
  } else if (dob && !isValidPastOrTodayDate(dob, options.referenceDate)) {
    errors.dateOfBirth =
      "Enter a valid date of birth that is not in the future.";
  }

  if (values.gender.trim().length > PATIENT_PROFILE_LIMITS.genderMax) {
    errors.gender = `Gender must not exceed ${PATIENT_PROFILE_LIMITS.genderMax} characters.`;
  }

  if (values.bloodGroup.trim().length > PATIENT_PROFILE_LIMITS.bloodGroupMax) {
    errors.bloodGroup = `Blood group must not exceed ${PATIENT_PROFILE_LIMITS.bloodGroupMax} characters.`;
  }

  if (
    values.emergencyContact.trim().length >
    PATIENT_PROFILE_LIMITS.emergencyContactMax
  ) {
    errors.emergencyContact = `Emergency contact must not exceed ${PATIENT_PROFILE_LIMITS.emergencyContactMax} characters.`;
  }

  if (values.address.trim().length > PATIENT_PROFILE_LIMITS.addressMax) {
    errors.address = `Address must not exceed ${PATIENT_PROFILE_LIMITS.addressMax} characters.`;
  }

  return errors;
}

export function validatePatientRegisterForm(
  values: PatientRegisterFormValues
): ValidationErrors<PatientRegisterField> {
  const errors: ValidationErrors<PatientRegisterField> =
    validateSharedPatientProfileFields(values);

  if (!values.email.trim()) {
    errors.email = "Email address is required.";
  } else if (!isValidEmail(values.email)) {
    errors.email = "Enter a valid email address.";
  }

  const passwordError = validatePasswordStrength(values.password);
  if (passwordError) {
    errors.password = passwordError;
  } else if (values.password.length > 128) {
    errors.password = "Password must not exceed 128 characters.";
  }

  if (!values.confirmPassword) {
    errors.confirmPassword = "Please confirm your password.";
  } else if (values.confirmPassword !== values.password) {
    errors.confirmPassword = "Passwords do not match.";
  }

  return errors;
}

export function validatePatientProfileForm(
  values: PatientProfileFormValues,
  options: ValidatePatientProfileOptions = {}
): ValidationErrors<PatientProfileField> {
  // medicalNotes is optional with no arbitrary frontend length limit per backend schema.
  return validateSharedPatientProfileFields(values, options);
}
