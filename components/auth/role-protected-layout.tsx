import { Suspense, type ReactNode } from "react";

import { AdminNavbar } from "@/components/admin/admin-navbar";
import { StaffNavbar } from "@/components/staff/staff-navbar";
import Navbar from "@/components/ui/Navbar";
import { asc, inArray } from "drizzle-orm";

import { db } from "@/db";
import { turf } from "@/db/model/turf.model";
import { getCurrentUserForRole } from "@/lib/auth/current-user";
import type { users } from "@/db/model/user.model";

type UserRole = typeof users.$inferSelect.role;

export function RoleProtectedLayout({
    role,
    children,
}: {
    role: UserRole;
    children: ReactNode;
}) {
    return (
        <Suspense fallback={<div className="p-6 text-sm text-slate-600">Checking access...</div>}>
            <ProtectedContent role={role}>{children}</ProtectedContent>
        </Suspense>
    );
}

async function ProtectedContent({
    role,
    children,
}: {
    role: UserRole;
    children: ReactNode;
}) {
    const user = await getCurrentUserForRole(role);
    const venues =
        role === "STAFF" && user.turfIds.length > 1
            ? (
                  await db
                      .select({ id: turf.id, name: turf.name })
                      .from(turf)
                      .where(inArray(turf.id, user.turfIds))
                      .orderBy(asc(turf.name))
                      .all()
              ).map((venue) => ({ id: venue.id, name: venue.name ?? `Venue ${venue.id}` }))
            : [];

    return (
        <>
            <Navbar>
                {role === "ADMIN" && <AdminNavbar />}
                {role === "STAFF" && <StaffNavbar activeVenueId={user.turfId} venues={venues} />}
            </Navbar>
            {children}
        </>
    );
}
