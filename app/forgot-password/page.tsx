import AuthShell from "../login/AuthShell";
import ForgotPasswordClient from "./ForgotPasswordClient";

export const metadata = { title: "Forgot password | LocksAll" };

export default function ForgotPasswordPage() {
  return <AuthShell><ForgotPasswordClient /></AuthShell>;
}
