import { redirect } from "next/navigation";
import { DOCTOR_ROUTES } from "@/constants";

export default function HomePage() {
  redirect(DOCTOR_ROUTES.dashboard);
}
