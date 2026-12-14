import { AuthShell, AuthSwitchLink, Divider } from "@/components/auth/AuthShell";
import { AUTH_ERRORS } from "@/components/auth/AuthMessages";
import { LoginForm } from "@/components/auth/LoginForm";
import { OAuthButtons } from "@/components/auth/OAuthButtons";
import { Alert } from "@/components/ui/Alert";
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
  return (
    <AuthShell
      title="Log in"
      subtitle={`Welcome back to ${APP_NAME}.`}
      footer={
        <>
          New here?{" "}
          <AuthSwitchLink href={signupHref} standalone={standalone}>
            Create an account
          </AuthSwitchLink>
        </>
      }
    >
      {errorCode && <Alert tone="error">{AUTH_ERRORS[errorCode] ?? "Something went wrong. Please try again."}</Alert>}
      <OAuthButtons next={next} />
      <Divider label="or with email" />
      <LoginForm next={next} />
    </AuthShell>
  );
}
