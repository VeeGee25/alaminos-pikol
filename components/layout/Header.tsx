import Link from "next/link";
import { Suspense } from "react";
import { APP_NAME } from "@/lib/config";
import { AccountMenu, AccountMenuSkeleton } from "./AccountMenu";
import { Container } from "./Container";
import { LogoMark } from "./Logo";
import { NavLinks } from "./NavLinks";

export function Header() {
  return (
    <header className="sticky top-0 z-40 border-b border-border/70 bg-background/95 backdrop-blur-md">
      <Container className="flex h-16 items-center justify-between gap-2 sm:gap-4">
        <Link href="/" className="flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap font-bold tracking-tight text-primary">
          <LogoMark />
          <span className="text-base max-[359px]:w-16 max-[359px]:whitespace-normal max-[359px]:text-sm max-[359px]:leading-tight sm:text-lg">{APP_NAME}</span>
        </Link>
        <NavLinks />
        <Suspense fallback={<AccountMenuSkeleton />}>
          <AccountMenu />
        </Suspense>
      </Container>
    </header>
  );
}
