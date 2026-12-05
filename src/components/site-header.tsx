import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { getCampOptions } from "@/db/queries";
import type { Theme } from "@/i18n/config";
import type { CampOption } from "@/lib/types";
import { CampSwitcher, NavLinks, UserMenu } from "./nav";
import { Icon3d } from "./ui";

async function SwitcherWithData() {
  // Always render per request (also on the static 404 page) so the list is fresh.
  await connection();
  let camps: CampOption[] = [];
  try {
    camps = await getCampOptions();
  } catch (error) {
    // The page body shows the real error; the header should never take the app down.
    console.error("[site-header] could not load camps", error);
  }
  return <CampSwitcher camps={camps} />;
}

function SwitcherFallback() {
  return <div className="h-[34px] w-44 animate-pulse rounded-xl bg-snow/10 sm:w-56" />;
}

export function SiteHeader({ theme, tagline }: { theme: Theme; tagline: string }) {
  return (
    <header className="sticky top-0 z-40 border-b border-black/20 bg-night/95 text-snow backdrop-blur print:hidden">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-5 gap-y-2 px-4 py-2.5 sm:px-6">
        <Link href="/" className="group flex items-center gap-2.5">
          <span className="grid size-9 place-items-center rounded-xl bg-snow/10 ring-1 ring-snow/15 transition group-hover:bg-snow/15">
            <Icon3d name="key" size={26} />
          </span>
          <span className="leading-tight">
            <span className="block text-[15px] font-extrabold tracking-tight" dir="ltr">
              Camp<span className="text-brand-500">-</span>Man
            </span>
            <span className="block text-[11px] font-medium text-[#a9a7a3]">{tagline}</span>
          </span>
        </Link>
        <div className="order-3 w-full min-w-0 lg:order-none lg:w-auto lg:flex-1">
          <NavLinks />
        </div>
        <div className="ms-auto flex items-center gap-2">
          <Suspense fallback={<SwitcherFallback />}>
            <SwitcherWithData />
          </Suspense>
          <UserMenu theme={theme} />
        </div>
      </div>
    </header>
  );
}
