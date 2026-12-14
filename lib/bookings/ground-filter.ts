/**
 * Parses the `ground` search param into a list of ground IDs.
 * Accepts a single ID ("11") or a comma-separated list ("11,12,14");
 * invalid entries are ignored and duplicates removed.
 */
export function parseGroundIds(value: string): number[] {
    const ids = value
        .split(",")
        .map((part) => Number(part.trim()))
        .filter((id) => Number.isSafeInteger(id) && id > 0);

    return [...new Set(ids)];
}
