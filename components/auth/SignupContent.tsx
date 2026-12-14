import { AuthSwitchLink, Divider } from "@/components/auth/AuthShell";
import { AuthPanel } from "@/components/auth/AuthPanel";
import { OAuthButtons } from "@/components/auth/OAuthButtons";
import { SignupForm } from "@/components/auth/SignupForm";
import { safeNextPath } from "@/lib/validators/auth";

export async function SignupContent({
  searchParams,
  standalone = false,
}: {
  searchParams: PageProps<"/signup">["searchParams"];
  standalone?: boolean;
}) {
  const sp = await searchParams;
  const next = safeNextPath(typeof sp.next === "string" ? sp.next : null);
  const loginHref = next === "/" ? "/login" : `/login?next=${encodeURIComponent(next)}`;
  return (
    <AuthPanel
      title="Create your account"
      subtitle="You need an account to book courts. Browsing is free."
      footer={
        <>
          Already have an account?{" "}
          <AuthSwitchLink href={loginHref} standalone={standalone}>
            Log in
          </AuthSwitchLink>
        </>
      }
    >
      <OAuthButtons next={next} />
      <Divider label="or sign up with email" />
      <SignupForm next={next} />
    </AuthPanel>
  );
}
