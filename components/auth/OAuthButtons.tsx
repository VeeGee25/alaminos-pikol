import { signInWithOAuth } from "@/lib/auth/actions";
import { OAUTH_PROVIDERS, type OAuthProvider } from "@/lib/config";
import { buttonClasses } from "@/components/ui/Button";

const LABELS: Record<OAuthProvider, string> = { google: "Google", facebook: "Facebook" };

/** Hidden until the Meta app can go live. Empty this list to show them again. */
const HIDDEN: OAuthProvider[] = ["facebook"];

/** Providers with real credentials, from NEXT_PUBLIC_OAUTH_PROVIDERS (comma list). */
function enabledProviders(): Set<string> {
  return new Set(
    (process.env.NEXT_PUBLIC_OAUTH_PROVIDERS ?? "")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );
}

function GoogleLogo() {
  return (
    <svg aria-hidden="true" viewBox="0 0 48 48" className="h-5 w-5 shrink-0">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

export function OAuthButtons({ next }: { next: string }) {
  const enabled = enabledProviders();
  return (
    <div className="space-y-2">
      {OAUTH_PROVIDERS.filter((provider) => !HIDDEN.includes(provider)).map((provider) => {
        const isEnabled = enabled.has(provider);
        return (
          <form key={provider} action={signInWithOAuth}>
            <input type="hidden" name="provider" value={provider} />
            <input type="hidden" name="next" value={next} />
            <button
              type="submit"
              disabled={!isEnabled}
              className={buttonClasses({
                variant: "secondary",
                fullWidth: true,
                className: "!border-2 !border-primary/40 !bg-white shadow-md shadow-black/15 hover:!border-primary hover:shadow-lg",
              })}
            >
              {provider === "google" && <GoogleLogo />}
              Continue with {LABELS[provider]}
              {!isEnabled && <span className="text-xs font-normal text-muted">(not set up yet)</span>}
            </button>
          </form>
        );
      })}
    </div>
  );
}
