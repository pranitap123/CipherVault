/** Case-insensitive substring filter. Prisma passes % and _ through as wildcards. */
export const containsText = (text: string) => ({
    contains: text.replace(/[\\%_]/g, "\\$&"),
    mode: "insensitive" as const,
});
