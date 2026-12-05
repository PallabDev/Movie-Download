/**
 * Shared safe HTTP/JSON response parsing helpers to prevent raw SyntaxError crashes
 * when upstream services return HTML error pages, plain text, or empty bodies.
 */

export interface SafeJsonResult<T = any> {
    ok: boolean;
    data?: T;
    rawText: string;
    error?: string;
}

export function safeParseJsonText<T = any>(
    rawText: string,
    context = "Upstream service",
    statusCode?: number
): SafeJsonResult<T> {
    const trimmed = (rawText || "").replace(/^\uFEFF/, "").trim();
    if (!trimmed) {
        return {
            ok: false,
            rawText,
            error: statusCode
                ? `${context} returned an empty response (HTTP ${statusCode})`
                : `${context} returned an empty response`,
        };
    }

    try {
        return { ok: true, data: JSON.parse(trimmed) as T, rawText };
    } catch {
        const looksHtml = /^<(?:!DOCTYPE|html|head|body)/i.test(trimmed);
        const statusPart = statusCode ? ` (HTTP ${statusCode})` : "";
        const error = looksHtml
            ? `${context} returned an HTML error page instead of JSON${statusPart}`
            : `${context} returned an unexpected non-JSON response${statusPart}`;
        return { ok: false, rawText, error };
    }
}

export async function safeReadJson<T = any>(
    res: Response,
    context = "Upstream service"
): Promise<SafeJsonResult<T>> {
    let rawText = "";
    try {
        rawText = await res.text();
    } catch (err: any) {
        return {
            ok: false,
            rawText: "",
            error: `${context} response stream failed (HTTP ${res.status}): ${err?.message || String(err)}`,
        };
    }
    return safeParseJsonText<T>(rawText, context, res.status);
}
