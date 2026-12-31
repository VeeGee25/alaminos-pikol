import { OAuthButtons } from "@/components/auth/OAuthButtons";
import { SignupFlow } from "@/components/auth/SignupFlow";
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
  const applying = next.startsWith("/owner/apply");
  return (
    <SignupFlow
      next={next}
      loginHref={next === "/" ? "/login" : `/login?next=${encodeURIComponent(next)}`}
      standalone={standalone}
      title={applying ? "List your courts" : "Create your account"}
      subtitle={applying ? "Create an account to apply. Listing is free." : "You need an account to book courts. Browsing is free."}
      providers={<OAuthButtons next={next} divider="or sign up with email" />}
    />
  );
}
