import { AdminFormPage } from "@/components/admin/admin-form-page";
import { CreateTurfForm } from "@/components/admin/forms/create-turf-form";
import { getCurrentUserForRole } from "@/lib/auth/current-user";
import { Suspense } from "react";

export default function CreateTurfPage() {
    return (
        <Suspense fallback={<div>Loading admin page...</div>}>
            <CreateTurfPageContent />
        </Suspense>
    );
}

async function CreateTurfPageContent() {
    await getCurrentUserForRole("ADMIN");

    return (
        <AdminFormPage
            description="Add a turf with its name and optional address."
            title="Create turf"
        >
            <CreateTurfForm />
        </AdminFormPage>
    );
}