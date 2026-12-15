import { asc, eq } from "drizzle-orm";
import Link from "next/link";
import { Suspense } from "react";

import { StaffVenuesManager, type StaffLogin } from "@/components/admin/staff-venues-manager";
import { db } from "@/db";
import { turf } from "@/db/model/turf.model";
import { users } from "@/db/model/user.model";
import { userTurfs } from "@/db/model/userTurf.model";
import { getCurrentUserForRole } from "@/lib/auth/current-user";

export default function AdminStaffPage() {
    return (
        <Suspense fallback={<p className="p-6 text-sm text-slate-600">Loading staff...</p>}>
            <AdminStaffContent />
        </Suspense>
    );
}

async function AdminStaffContent() {
    await getCurrentUserForRole("ADMIN");

    const [venues, staffRows, extraRows] = await Promise.all([
        db.select({ id: turf.id, name: turf.name }).from(turf).orderBy(asc(turf.name)).all(),
        db
            .select({ id: users.id, username: users.username, mainTurfId: users.turfId })
            .from(users)
            .where(eq(users.role, "STAFF"))
            .orderBy(asc(users.username))
            .all(),
        db.select({ userId: userTurfs.userId, turfId: userTurfs.turfId }).from(userTurfs).all(),
    ]);

    const staff: StaffLogin[] = staffRows.map((login) => {
        const turfIds = login.mainTurfId === null ? [] : [login.mainTurfId];
        for (const row of extraRows) {
            if (row.userId === login.id && !turfIds.includes(row.turfId)) turfIds.push(row.turfId);
        }
        return { ...login, turfIds };
    });

    return (
        <main className="min-h-screen bg-slate-100 px-4 py-8 sm:px-6">
            <div className="mx-auto max-w-6xl space-y-6">
                <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                        <p className="text-sm font-semibold uppercase tracking-widest text-indigo-600">Staff</p>
                        <h1 className="mt-2 text-3xl font-bold text-slate-900">Staff venues</h1>
                        <p className="mt-1 max-w-2xl text-slate-600">
                            Tick every venue a login manages. A login with more than one venue (a manager) gets a
                            venue switcher in its menu and can handle bookings at each of them.
                        </p>
                    </div>
                    <Link
                        className="w-fit rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                        href="/admin/create-user"
                    >
                        Create user
                    </Link>
                </header>
                <StaffVenuesManager
                    staff={staff}
                    venues={venues.map((venue) => ({ id: venue.id, name: venue.name ?? `Venue ${venue.id}` }))}
                />
            </div>
        </main>
    );
}
