"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { signUp, type FormState } from "@/lib/auth/actions";
import { AuthPanel } from "@/components/auth/AuthPanel";
import { AuthSwitchLink } from "@/components/auth/AuthShell";
import { ResendConfirmation } from "@/components/auth/ResendConfirmation";
import { SignupForm } from "@/components/auth/SignupForm";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { useSafeActionState } from "@/lib/hooks/useSafeActionState";

interface Props {
  next: string;
  loginHref: string;
  standalone: boolean;
  title: string;
  subtitle: string;
  /** The provider buttons, rendered on the server. */
  providers: ReactNode;
}

/** The sign-up panel: the form, then a "check your email" view in its place. */
export function SignupFlow(props: Props) {
  // Remounting is how "use a different email" clears the sent state.
  const [attempt, setAttempt] = useState(0);
  return <Attempt key={attempt} {...props} restart={() => setAttempt(attempt + 1)} />;
}

function Attempt({ next, loginHref, standalone, title, subtitle, providers, restart }: Props & { restart: () => void }) {
  const [result, action] = useSafeActionState<FormState & { email?: string }>(async (prev, data) => {
    const answer = await signUp(prev, data);
    return { ...answer, email: String(data.get("email") ?? "") };
  }, {});

  const login = (
    <AuthSwitchLink href={loginHref} standalone={standalone}>
      Log in
    </AuthSwitchLink>
  );

  if (result.message && result.email) {
    return (
      <AuthPanel focusTitle title="Check your email" subtitle="One tap finishes your account." footer={<>Already confirmed? {login}</>}>
        <Alert tone="success">{result.message}</Alert>
        <p className="text-sm text-muted">
          Already have an account?{" "}
          <AuthSwitchLink href={loginHref} standalone={standalone} inline>
            Log in
          </AuthSwitchLink>{" "}
          or{" "}
          <Link href={next === "/" ? "/forgot-password" : `/forgot-password?next=${encodeURIComponent(next)}`} className="py-3 font-semibold text-primary underline underline-offset-2">
            reset your password
          </Link>
          . If you signed up with Google, use that.
        </p>
        <p className="text-sm text-muted">Nothing there? Look in your spam folder.</p>
        <ResendConfirmation email={result.email} next={next} label="Resend link" startWaiting />
        <Button variant="ghost" fullWidth onClick={restart}>
          Use a different email
        </Button>
      </AuthPanel>
    );
  }

  return (
    <AuthPanel title={title} subtitle={subtitle} footer={<>Already have an account? {login}</>}>
      {providers}
      <SignupForm next={next} result={result} action={action} />
      <p className="text-center text-xs text-muted">
        By creating an account you agree to the{" "}
        <Link href="/terms" target="_blank" className="-mx-1.5 px-1.5 py-3.5 font-medium text-primary underline underline-offset-2">
          Terms
        </Link>{" "}
        and{" "}
        <Link href="/privacy" target="_blank" className="py-3.5 font-medium text-primary underline underline-offset-2">
          Privacy Policy
        </Link>
        .
      </p>
    </AuthPanel>
  );
}
