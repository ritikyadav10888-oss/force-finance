import { getCurrentUserForRole } from "@/lib/auth/current-user";

type RoleDashboardProps = {
    role: "ACCOUNTANT" | "STAFF";
};

const dashboardDetails = {
    ACCOUNTANT: {
        title: "Accountant account",
        description: "Manage finance records and review payment activity.",
    },
    STAFF: {
        title: "Staff account",
        description: "Manage bookings and day-to-day operations.",
    },
} as const;

export async function RoleDashboard({ role }: RoleDashboardProps) {
    const user = await getCurrentUserForRole(role);
    const details = dashboardDetails[role];

    return (
        <main className="min-h-screen bg-slate-100 px-4 py-12">
            <section className="mx-auto w-full max-w-4xl rounded-2xl bg-white p-8 shadow-lg sm:p-10">
                <p className="text-sm font-semibold uppercase tracking-widest text-indigo-600">
                    Finance
                </p>
                <h1 className="mt-2 text-3xl font-bold text-slate-900">
                    {details.title}
                </h1>
                <p className="mt-2 text-slate-600">{details.description}</p>
                <p className="mt-6 text-sm text-slate-500">
                    Signed in as <span className="font-medium text-slate-700">{user.username}</span>
                </p>
            </section>
        </main>
    );
}
