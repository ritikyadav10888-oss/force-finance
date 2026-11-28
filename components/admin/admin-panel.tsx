import { AdminNavbar } from "@/components/admin/admin-navbar";

export type TurfRecord = {
    id: number;
    name: string | null;
    address: string | null;
};

export type PlatformRecord = {
    id: number;
    name: string;
    turfId: number | null;
};

type AdminPanelProps = {
    initialTurfs: TurfRecord[];
    initialPlatforms: PlatformRecord[];
};

export function AdminPanel({ initialTurfs: turfs, initialPlatforms: platforms }: AdminPanelProps) {
    return (
        <main className="min-h-screen bg-slate-100 px-4 py-8 sm:px-6">
            <div className="mx-auto max-w-6xl space-y-8">
                <header>
                    <p className="text-sm font-semibold uppercase tracking-widest text-indigo-600">
                        Administration
                    </p>
                    <h1 className="mt-2 text-3xl font-bold text-slate-900">Turf dashboard</h1>
                    <p className="mt-2 text-slate-600">
                        View all turfs and their grounds, or use the actions below to manage them.
                    </p>
                </header>

                <AdminNavbar />

                <section aria-labelledby="turfs-heading" id="all-turfs">
                    <div className="mb-4">
                        <h2 className="text-xl font-semibold text-slate-900" id="turfs-heading">
                            All turfs
                        </h2>
                        <p className="mt-1 text-sm text-slate-500">
                            {turfs.length} {turfs.length === 1 ? "turf" : "turfs"} · {platforms.length}{" "}
                            {platforms.length === 1 ? "ground" : "grounds"}
                        </p>
                    </div>
                    {turfs.length === 0 ? (
                        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
                            No turfs have been added yet.
                        </div>
                    ) : (
                        <div className="grid gap-4 md:grid-cols-2">
                            {turfs.map((turf) => {
                                const grounds = platforms.filter((platform) => platform.turfId === turf.id);

                                return (
                                    <article className="rounded-2xl bg-white p-6 shadow-sm" key={turf.id}>
                                        <h3 className="text-lg font-semibold text-slate-900">
                                            {turf.name ?? `Turf ${turf.id}`}
                                        </h3>
                                        <p className="mt-1 text-sm text-slate-500">
                                            {turf.address || "No address provided"}
                                        </p>
                                        <div className="mt-4 border-t border-slate-100 pt-4">
                                            <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                                                Grounds ({grounds.length})
                                            </h4>
                                            {grounds.length ? (
                                                <ul className="mt-2 flex flex-wrap gap-2">
                                                    {grounds.map((ground) => (
                                                        <li
                                                            className="rounded-full bg-indigo-50 px-3 py-1 text-sm text-indigo-700"
                                                            key={ground.id}
                                                        >
                                                            {ground.name}
                                                        </li>
                                                    ))}
                                                </ul>
                                            ) : (
                                                <p className="mt-2 text-sm text-slate-500">
                                                    No grounds assigned.
                                                </p>
                                            )}
                                        </div>
                                    </article>
                                );
                            })}
                        </div>
                    )}
                </section>

                <section aria-labelledby="unassigned-heading">
                    <h2 className="text-xl font-semibold text-slate-900" id="unassigned-heading">
                        Unassigned grounds
                    </h2>
                    {platforms.filter((platform) => platform.turfId === null).length === 0 ? (
                        <p className="mt-2 text-sm text-slate-500">No unassigned grounds.</p>
                    ) : (
                        <ul className="mt-3 flex flex-wrap gap-2">
                            {platforms
                                .filter((platform) => platform.turfId === null)
                                .map((platform) => (
                                    <li
                                        className="rounded-full bg-amber-50 px-3 py-1.5 text-sm text-amber-800"
                                        key={platform.id}
                                    >
                                        {platform.name}
                                    </li>
                                ))}
                        </ul>
                    )}
                </section>
            </div>
        </main>
    );
}
