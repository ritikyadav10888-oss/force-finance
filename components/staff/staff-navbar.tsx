"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { VenueSwitcher, type VenueOption } from "@/components/staff/venue-switcher";

const staffActions = [
    { href: "/staff/schedule", label: "Schedule" },
    { href: "/staff/booking", label: "Create Booking" },
];

export function StaffNavbar({
    venues = [],
    activeVenueId = null,
}: {
    /** Venues this login manages; a switcher is shown when there is more than one. */
    venues?: VenueOption[];
    activeVenueId?: number | null;
} = {}) {
    const pathname = usePathname();

    return (
        <>
            {venues.length > 1 && <VenueSwitcher activeId={activeVenueId} venues={venues} />}
            {staffActions.map((action) => {
                const isActive =
                    pathname === action.href || pathname.startsWith(`${action.href}/`);

                return (
                    <Link
                        aria-current={isActive ? "page" : undefined}
                        className={`rounded-lg px-3 py-2.5 text-sm font-medium tracking-wide text-slate-600 uppercase transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 ${isActive ? "text-slate-900 underline decoration-2 underline-offset-8" : ""
                            }`}
                        href={action.href}
                        key={action.href}
                    >
                        {action.label}
                    </Link>
                );
            })}
        </>
    );
}
