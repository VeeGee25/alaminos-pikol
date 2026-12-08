import Link from "next/link";
import { Suspense } from "react";
import { APP_NAME } from "@/lib/config";
import { AccountMenu, AccountMenuSkeleton } from "./AccountMenu";
import { Container } from "./Container";
import { LogoMark } from "./Logo";
import { NavLinks } from "./NavLinks";

export function Header() {
  return (
    <header className="sticky top-0 z-40 border-b border-border/70 bg-background/80 backdrop-blur-md">
      <Container className="flex h-16 items-center justify-between gap-4">
        <Link href="/" className="flex min-h-11 items-center gap-2 font-bold tracking-tight text-primary">
          <LogoMark />
          <span className="text-lg">{APP_NAME}</span>
        </Link>
        <NavLinks />
        <Suspense fallback={<AccountMenuSkeleton />}>
          <AccountMenu />
        </Suspense>
      </Container>
    </header>
  );
}
