import Link from "next/link";

export default function StaffPage() {
    return (
        <main className="min-h-screen bg-slate-100 px-4 py-8 sm:px-6">
            <div className="mx-auto max-w-6xl space-y-8">
                <header className="space-y-5">
                    <div>
                        <p className="text-sm font-semibold uppercase tracking-widest text-indigo-600">
                            Finance
                        </p>
                        <h1 className="mt-2 text-3xl font-bold text-slate-900">
                            Staff
                        </h1>
                    </div>
                    <nav
                        aria-label="Staff actions"
                        className="flex flex-wrap gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
                    >
                        <Link
                            className="rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
                            href="/staff/booking"
                        >
                            Create booking
                        </Link>
                        <Link
                            className="rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
                            href="/staff/pending-booking"
                        >
                            List pending bookings
                        </Link>
                    </nav>
                </header>
            </div>
        </main>
    );
}
