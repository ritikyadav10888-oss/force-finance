import { Suspense } from "react";

import { AdminFormPage } from "@/components/admin/admin-form-page";
import { CreateUserForm } from "@/components/admin/forms/create-user-form";
import { getCurrentUserForRole } from "@/lib/auth/current-user";

async function CreateUserContent() {
    await getCurrentUserForRole("ADMIN");

    return (
        <AdminFormPage
            description="Create an account for a staff member or accountant."
            title="Create user"
        >
            <CreateUserForm />
        </AdminFormPage>
    );
}

export default function CreateUserPage() {
    return (
        <Suspense fallback={<div>Loading admin page...</div>}>
            <CreateUserContent />
        </Suspense>
    );
}