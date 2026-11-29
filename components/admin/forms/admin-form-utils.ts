export function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null;
}

export function getApiError(value: unknown): string {
    return isRecord(value) && typeof value.error === "string"
        ? value.error
        : "The request failed. Please try again.";
}

export async function postAdminForm(
    url: string,
    body: Record<string, unknown>,
): Promise<unknown> {
    const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
    });
    const result: unknown = await response.json();

    if (!response.ok) {
        throw new Error(getApiError(result));
    }

    return result;
}
