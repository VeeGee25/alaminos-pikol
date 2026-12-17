import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/auth/RoleGate";
import { UserControls } from "@/components/admin/ModerationForms";
import { ClaimControls } from "@/components/admin/ClaimLink";
import { EditOwnerEmail } from "@/components/admin/EditOwnerEmail";
import { Alert } from "@/components/ui/Alert";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { Button, LinkButton } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { Select } from "@/components/ui/Select";
import { requireRole } from "@/lib/auth/guards";
import { displayEmail, isPlaceholderEmail } from "@/lib/claims/placeholder";
import { ADMIN_USERS_PAGE_SIZE, getAdminUsers, getAvatarUrls, getOwnerClaims, type AdminUserFilter, type UserRole } from "@/lib/admin/queries";
import { formatManila } from "@/lib/time";
import { PageHeader } from "@/components/owner/PageHeader";
import { Icon, type IconName } from "@/components/layout/Icon";

export const metadata: Metadata = { title: "Users · Admin" };

const ROLE_LABEL: Record<UserRole, string> = { player: "Player", owner: "Owner", admin: "Admin" };

function one(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v) ?? "";
}

function parseFilter(sp: Record<string, string | string[] | undefined>): AdminUserFilter {
  const role = one(sp.role);
  const page = Number.parseInt(one(sp.page), 10);
  return {
    search: one(sp.q).trim().slice(0, 100),
    role: role === "player" || role === "owner" || role === "admin" ? role : null,
    suspended: one(sp.suspended) === "1" ? true : null,
    page: Number.isFinite(page) && page > 0 ? page : 1,
  };
}

function pageHref(f: AdminUserFilter, page: number): string {
  const p = new URLSearchParams();
  if (f.search) p.set("q", f.search);
  if (f.role) p.set("role", f.role);
  if (f.suspended) p.set("suspended", "1");
  if (page > 1) p.set("page", String(page));
  const s = p.toString();
  return s ? `/admin/users?${s}` : "/admin/users";
}

async function AdminUsersContent({ searchParams }: PageProps<"/admin/users">) {
  const { userId } = await requireRole("admin", "/admin/users");
  const sp = await searchParams;
  const filter = parseFilter(sp);
  const { users, total } = await getAdminUsers(filter);
  const pages = Math.max(1, Math.ceil(total / ADMIN_USERS_PAGE_SIZE));
  const returnTo = pageHref(filter, filter.page);
  const [claims, avatars] = await Promise.all([getOwnerClaims(users.map((u) => u.id)), getAvatarUrls(users.map((u) => u.id))]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Users"
        description="Suspended users can still browse but can't book, join Open Play or post reviews. Make someone an owner here only if they skipped the application; an owner with venues can't be made a player. Deleting an account erases their login and personal details for good; past bookings and reviews stay as “Deleted user”. Delete an owner's venues before their account."
      />
      {one(sp.deleted) === "user" && <Alert tone="success">Account deleted.</Alert>}

      <form method="get" action="/admin/users" className="grid gap-3 rounded-card border border-border bg-surface p-4 shadow-sm sm:grid-cols-[1fr_auto_auto_auto] sm:items-end">
        <div>
          <Label htmlFor="q">Search</Label>
          <Input id="q" name="q" type="search" placeholder="Name, email or mobile" defaultValue={filter.search} />
        </div>
        <div>
          <Label htmlFor="role">Role</Label>
          <Select id="role" name="role" defaultValue={filter.role ?? ""}>
            <option value="">Any role</option>
            <option value="player">Players</option>
            <option value="owner">Owners</option>
            <option value="admin">Admins</option>
          </Select>
        </div>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" name="suspended" value="1" defaultChecked={filter.suspended === true} className="h-4 w-4" />
          Suspended only
        </label>
        <Button type="submit">
          Search
        </Button>
      </form>

      <p className="text-sm text-muted" aria-live="polite">
        {total === 0 ? "No users match." : `${total} ${total === 1 ? "user" : "users"}`}
        {pages > 1 && ` · page ${filter.page} of ${pages}`}
      </p>

      {users.length > 0 && (
        <ul className="space-y-3">
          {users.map((u) => {
            const name = u.full_name || displayEmail(u.email) || "Unnamed user";
            const claim = claims.get(u.id);
            return (
              <li key={u.id}>
                <Card className="relative space-y-5 overflow-hidden p-5 sm:p-6">
                  <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-16 h-48 w-72 rotate-12 bg-gradient-to-br from-primary-light/70 to-transparent" />
                  <div className="relative flex flex-wrap items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-4">
                      <Avatar src={avatars.get(u.id)} name={u.full_name ?? displayEmail(u.email)} className="!h-14 !w-14 shrink-0 !rounded-2xl text-lg" />
                      <div className="min-w-0">
                        <p className="text-xl font-bold leading-tight">
                          {u.full_name || <span className="text-muted">No name yet</span>}
                          {u.id === userId && <span className="ml-2 text-sm font-normal text-muted">(you)</span>}
                        </p>
                        <p className="break-all text-sm text-muted">
                          {displayEmail(u.email)}
                          {u.mobile_number && (
                            <>
                              {" · "}
                              <a href={`tel:${u.mobile_number}`} className="text-primary hover:underline">
                                {u.mobile_number}
                              </a>
                            </>
                          )}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-semibold ${
                          u.role === "admin" ? "bg-accent/15 text-accent" : u.role === "owner" ? "bg-primary-light text-primary" : "bg-border/50 text-muted"
                        }`}
                      >
                        <Icon name={u.role === "admin" ? "shield" : u.role === "owner" ? "crown" : "user"} className="h-4 w-4" />
                        {ROLE_LABEL[u.role]}
                      </span>
                      {u.is_suspended && <Badge tone="error">Suspended</Badge>}
                      {claim && <Badge tone="neutral">Not claimed</Badge>}
                    </div>
                  </div>
                  <dl className="relative grid grid-cols-2 gap-y-4 sm:grid-cols-3 lg:grid-cols-5 lg:gap-y-0">
                    {[
                      { icon: "calendar", label: "Joined", value: formatManila(u.created_at, "MMM d, yyyy") },
                      { icon: "clock", label: "Last sign-in", value: u.last_sign_in_at ? formatManila(u.last_sign_in_at, "MMM d, yyyy") : "Never" },
                      { icon: "calendar", label: "Bookings", value: String(Number(u.booking_count)) },
                      { icon: "eyeOff", label: "No-shows", value: String(Number(u.no_show_count)), bad: Number(u.no_show_count) > 0 },
                      { icon: "pin", label: "Venues", value: String(Number(u.venue_count)) },
                    ].map((s, i) => (
                      <div key={s.label} className={`flex items-center gap-3 ${i > 0 ? "lg:border-l lg:border-border lg:pl-5" : ""} ${i < 4 ? "lg:pr-5" : ""}`}>
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-light text-primary">
                          <Icon name={s.icon as IconName} className="h-5 w-5" />
                        </span>
                        <div>
                          <dt className="text-sm text-muted">{s.label}</dt>
                          <dd className={`text-sm font-semibold leading-tight ${s.bad ? "text-error" : ""}`}>{s.value}</dd>
                        </div>
                      </div>
                    ))}
                  </dl>
                  {claim && u.role === "owner" && !u.is_suspended && <ClaimControls userId={u.id} active={claim.active} />}
                  {u.id !== userId && (
                    <div className="relative border-t border-border pt-5">
                      <UserControls
                        userId={u.id}
                        name={name}
                        role={u.role}
                        suspended={u.is_suspended}
                        returnTo={returnTo}
                        leading={
                          <EditOwnerEmail
                            userId={u.id}
                            email={isPlaceholderEmail(u.email) ? "" : (u.email ?? "")}
                            invite={u.role === "owner" && !u.last_sign_in_at}
                          />
                        }
                      />
                    </div>
                  )}
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      {pages > 1 && (
        <nav aria-label="Pages" className="flex items-center justify-between gap-3">
          {filter.page > 1 ? (
            <LinkButton href={pageHref(filter, filter.page - 1)} variant="secondary">
              ← Newer
            </LinkButton>
          ) : (
            <span />
          )}
          {filter.page < pages && (
            <LinkButton href={pageHref(filter, filter.page + 1)} variant="secondary">
              Older →
            </LinkButton>
          )}
        </nav>
      )}
    </div>
  );
}

export default function AdminUsersPage(props: PageProps<"/admin/users">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AdminUsersContent {...props} />
    </Suspense>
  );
}
