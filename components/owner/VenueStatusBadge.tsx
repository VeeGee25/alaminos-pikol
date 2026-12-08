import { Badge } from "@/components/ui/Badge";

export function VenueStatusBadge({ published, suspended }: { published: boolean; suspended: boolean }) {
  if (suspended) return <Badge tone="error">Suspended</Badge>;
  if (published) return <Badge tone="success">● Live</Badge>;
  return <Badge tone="neutral">Draft</Badge>;
}
