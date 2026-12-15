"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const adminActions = [
    { href: "/admin", label: "Venues" },
    { href: "/admin/schedule", label: "Schedule" },
    { href: "/admin/bookings", label: "Bookings" },
    { href: "/admin/users", label: "Staff" },
    { href: "/admin/create-user", label: "Create User" },
    { href: "/admin/create-turf", label: "Create Turf" },
    { href: "/admin/create-ground", label: "Create Turf Ground" },
];

export function AdminNavbar() {
    const pathname = usePathname();

    return (
        <>
            {adminActions.map((action) => {
                const isActive =
                    action.href === "/admin"
                        ? pathname === "/admin"
                        : pathname === action.href || pathname.startsWith(`${action.href}/`);

                return (
                    <Link
                        aria-current={isActive ? "page" : undefined}
                        className={`rounded-lg px-3 py-2.5 text-sm font-medium tracking-wide text-slate-600 uppercase transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 ${
                            isActive ? "text-slate-900 underline decoration-2 underline-offset-8" : ""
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
