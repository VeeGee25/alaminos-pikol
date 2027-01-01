import { LinkButton } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

export default function SessionNotFound() {
  return (
    <Card className="mx-auto max-w-2xl space-y-3 text-center">
      <h1 className="text-2xl font-bold">We couldn&apos;t find that session</h1>
      <p className="text-sm text-muted">It may have been removed, or the link is incomplete.</p>
      <LinkButton href="/open-play" className="mx-auto">
        See Open Play sessions
      </LinkButton>
    </Card>
  );
}
