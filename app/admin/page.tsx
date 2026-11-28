import { Suspense } from "react";

import { db } from "@/db";
import { turf } from "@/db/model/turf.model";
import { turfPlatform } from "@/db/model/turfPlatform.model";
import { getCurrentUserForRole } from "@/lib/auth/current-user";
import { AdminPanel } from "@/components/admin/admin-panel";

export default function AdminPage() {
    return (
        <Suspense fallback={<AdminLoading />}>
            <AdminPageContent />
        </Suspense>
    );
}

async function AdminPageContent() {
    await getCurrentUserForRole("ADMIN");

    const [turfs, platforms] = await Promise.all([
        db.select().from(turf).all(),
        db.select().from(turfPlatform).all(),
    ]);

    return <AdminPanel initialTurfs={turfs} initialPlatforms={platforms} />;
}

function AdminLoading() {
    return (
        <main className="flex min-h-screen items-center justify-center bg-slate-100 px-4">
            <p className="text-sm text-slate-600">Loading admin tools...</p>
        </main>
    );
}