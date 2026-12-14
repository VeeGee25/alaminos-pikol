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
              className={buttonClasses({ variant: "secondary", size: "lg", fullWidth: true })}
            >
              Continue with {LABELS[provider]}
              {!isEnabled && <span className="text-xs font-normal text-muted">(not set up yet)</span>}
            </button>
          </form>
        );
      })}
    </div>
  );
}
