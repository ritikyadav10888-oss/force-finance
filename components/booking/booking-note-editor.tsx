"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { getApiError } from "@/components/admin/forms/admin-form-utils";
import { BOOKING_NOTE_MAX_LENGTH } from "@/validators/booking.validator";

export function BookingNoteEditor({
    bookingId,
    initialNote,
}: {
    bookingId: number;
    initialNote: string | null;
}) {
    const router = useRouter();
    const [note, setNote] = useState(initialNote ?? "");
    const [draft, setDraft] = useState(initialNote ?? "");
    const [isEditing, setIsEditing] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [saved, setSaved] = useState(false);

    async function saveNote() {
        setIsSaving(true);
        setError(null);
        setSaved(false);

        try {
            const response = await fetch(`/api/booking/${bookingId}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ note: draft }),
            });
            const result: unknown = await response.json().catch(() => null);

            if (!response.ok) {
                setError(getApiError(result));
                return;
            }

            const savedNote = draft.trim();
            setNote(savedNote);
            setDraft(savedNote);
            setIsEditing(false);
            setSaved(true);
            router.refresh();
        } catch {
            setError("Could not save the note. Please try again.");
        } finally {
            setIsSaving(false);
        }
    }

    return (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-6 py-5">
                <h2 className="text-lg font-bold text-slate-900">Note</h2>
                {!isEditing && (
                    <button
                        className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                        onClick={() => {
                            setDraft(note);
                            setIsEditing(true);
                            setSaved(false);
                            setError(null);
                        }}
                        type="button"
                    >
                        {note ? "Edit note" : "Add note"}
                    </button>
                )}
            </div>

            <div className="px-6 py-5">
                {isEditing ? (
                    <div className="space-y-3">
                        <textarea
                            autoFocus
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                            maxLength={BOOKING_NOTE_MAX_LENGTH}
                            onChange={(event) => setDraft(event.target.value)}
                            placeholder="e.g. Advance via GPay, bring own bats, birthday team…"
                            rows={4}
                            value={draft}
                        />
                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
                                disabled={isSaving}
                                onClick={saveNote}
                                type="button"
                            >
                                {isSaving ? "Saving..." : "Save note"}
                            </button>
                            <button
                                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                                disabled={isSaving}
                                onClick={() => {
                                    setDraft(note);
                                    setIsEditing(false);
                                    setError(null);
                                }}
                                type="button"
                            >
                                Cancel
                            </button>
                            <span className="ml-auto text-xs text-slate-500">
                                {draft.length}/{BOOKING_NOTE_MAX_LENGTH}
                            </span>
                        </div>
                    </div>
                ) : note ? (
                    <p className="whitespace-pre-wrap break-words text-slate-800">{note}</p>
                ) : (
                    <p className="text-sm text-slate-500">No note for this booking.</p>
                )}

                {error && <p className="mt-3 text-sm text-red-700" role="alert">{error}</p>}
                {saved && !isEditing && (
                    <p className="mt-3 text-sm text-emerald-700" role="status">Note saved.</p>
                )}
            </div>
        </section>
    );
}
