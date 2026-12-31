import { AuthSwitchLink } from "@/components/auth/AuthShell";
import { AuthPanel } from "@/components/auth/AuthPanel";
import { Alert } from "@/components/ui/Alert";
import { AUTH_ERRORS } from "@/components/auth/AuthMessages";
import { LoginForm } from "@/components/auth/LoginForm";
import { OAuthButtons } from "@/components/auth/OAuthButtons";
import { ResendConfirmation } from "@/components/auth/ResendConfirmation";
import { APP_NAME } from "@/lib/config";
import { safeNextPath } from "@/lib/validators/auth";

export async function LoginContent({
  searchParams,
  standalone = false,
}: {
  searchParams: PageProps<"/login">["searchParams"];
  standalone?: boolean;
}) {
  const sp = await searchParams;
  const next = safeNextPath(typeof sp.next === "string" ? sp.next : null);
  const errorCode = typeof sp.error === "string" ? sp.error : null;
  const signupHref = next === "/" ? "/signup" : `/signup?next=${encodeURIComponent(next)}`;
  const applying = next.startsWith("/owner/apply");
  const linkError = errorCode ? (AUTH_ERRORS[errorCode] ?? "Something went wrong. Please try again.") : undefined;
  const footerLink = (
    <AuthSwitchLink href={signupHref} standalone={standalone}>
      Create an account
    </AuthSwitchLink>
  );
  // An expired confirmation link gets its own view: one job, one email field.
  if (errorCode === "confirm_expired") {
    return (
      <AuthPanel
        title="Link expired"
        subtitle="One new email sorts it out."
        footer={
          <>
            Already confirmed?{" "}
            <AuthSwitchLink href={next === "/" ? "/login" : `/login?next=${encodeURIComponent(next)}`} standalone={standalone}>
              Log in
            </AuthSwitchLink>
          </>
        }
      >
        <Alert tone="error">{linkError}</Alert>
        <ResendConfirmation next={next} />
      </AuthPanel>
    );
  }
  return (
    <AuthPanel
      title="Log in"
      subtitle={applying ? "Log in to apply as a court owner." : `Welcome back to ${APP_NAME}.`}
      footer={
        <>
          New here? {footerLink}
        </>
      }
    >
      <OAuthButtons next={next} divider="or log in with email" />
      <LoginForm next={next} linkError={linkError} />
    </AuthPanel>
  );
}
