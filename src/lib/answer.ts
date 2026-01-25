export function normalizeAnswer(s: string) {
    return s   
        .toLowerCase()
        .trim()
        .replace(/[^\w\s]/g, "")
        .replace(/\s+/g, "");
}

export function isCorrectAnswer(input: string, expected: string) {
    return normalizeAnswer(input) === normalizeAnswer(expected);
}