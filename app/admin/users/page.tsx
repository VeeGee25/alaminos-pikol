import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/auth/RoleGate";
import { EmptyList } from "@/components/admin/EmptyList";
import { ListToolbar } from "@/components/admin/ListToolbar";
import { UserCard } from "@/components/admin/UserCard";
import { Alert } from "@/components/ui/Alert";
import { requireRole } from "@/lib/auth/guards";
import { displayEmail, isPlaceholderEmail } from "@/lib/claims/placeholder";
import { ADMIN_USERS_PAGE_SIZE, getAdminUsers, getAvatarUrls, getOwnerClaims, type AdminUserFilter } from "@/lib/admin/queries";
import { formatManila } from "@/lib/time";
import { PageHeader } from "@/components/owner/PageHeader";

export const metadata: Metadata = { title: "Users · Admin" };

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
  const returnTo = pageHref(filter, filter.page);
  const [claims, avatars] = await Promise.all([getOwnerClaims(users.map((u) => u.id)), getAvatarUrls(users.map((u) => u.id))]);

  return (
    <div className="space-y-5">
      <PageHeader title="Users" description="Open an account to see its history or change its role." />
      <details className="max-w-prose text-sm">
        <summary className="flex min-h-11 cursor-pointer items-center font-medium text-primary">What each action does</summary>
        <ul className="list-disc space-y-1 pl-5 text-muted">
          <li>Suspended users can still browse but can&apos;t book, join Open Play or post reviews.</li>
          <li>Make someone an owner only if they skipped the application. An owner with venues can&apos;t be made a player.</li>
          <li>Deleting erases their login and personal details for good. Past bookings and reviews stay as “Deleted user”.</li>
          <li>Delete an owner&apos;s venues before their account.</li>
        </ul>
      </details>
      {one(sp.deleted) === "user" && <Alert tone="success">Account deleted.</Alert>}

      <ListToolbar
        path="/admin/users"
        params={{ q: filter.search, role: filter.role ?? "", suspended: filter.suspended ? "1" : "" }}
        filters={[
          {
            name: "role",
            label: "Role",
            icon: "user",
            none: "",
            options: [["", "Any role"], ["player", "Players"], ["owner", "Owners"], ["admin", "Admins"]],
          },
          { name: "suspended", label: "Status", icon: "pause", none: "", options: [["", "Any status"], ["1", "Suspended only"]] },
        ]}
        searchLabel="Search users"
        placeholder="Name, email or mobile"
        page={filter.page}
        pageSize={ADMIN_USERS_PAGE_SIZE}
        total={total}
        noun={["user", "users"]}
      />

      {users.length === 0 && (
        <EmptyList
          text="No users match this search and these filters."
          clearHref={filter.search || filter.role || filter.suspended || filter.page > 1 ? "/admin/users" : undefined}
        />
      )}

      {users.length > 0 && (
        <ul className="space-y-3">
          {users.map((u) => (
            <UserCard
              key={u.id}
              userId={u.id}
              fullName={u.full_name}
              email={displayEmail(u.email)}
              editableEmail={isPlaceholderEmail(u.email) ? "" : (u.email ?? "")}
              mobile={u.mobile_number}
              avatarUrl={avatars.get(u.id)}
              role={u.role}
              suspended={u.is_suspended}
              joined={formatManila(u.created_at, "MMM d, yyyy")}
              lastSignIn={u.last_sign_in_at ? formatManila(u.last_sign_in_at, "MMM d, yyyy") : null}
              bookings={Number(u.booking_count)}
              noShows={Number(u.no_show_count)}
              venues={Number(u.venue_count)}
              claim={claims.get(u.id)}
              isSelf={u.id === userId}
              returnTo={returnTo}
            />
          ))}
        </ul>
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
