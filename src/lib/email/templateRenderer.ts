import { prisma } from "@/lib/prisma";

export interface RenderedEmailResult {
  subject: string;
  html: string;
  text: string;
  source: "DATABASE" | "FALLBACK";
}

/**
 * Replaces {{variableName}} tokens in a template string using a key-value dictionary.
 * Unknown or undefined variables are safely replaced with an empty string ("")
 * to prevent leaking token identifiers or throwing runtime errors.
 */
export function interpolateVariables(
  templateStr: string,
  variables: Record<string, unknown> = {},
): string {
  if (!templateStr) return "";

  return templateStr.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (match, token: string) => {
    if (Object.prototype.hasOwnProperty.call(variables, token)) {
      const val = variables[token];
      if (val === null || val === undefined) return "";
      return String(val);
    }
    return "";
  });
}

/**
 * Resolves email subject, HTML body, and text body.
 * Attempts to load an active custom template from the database first.
 * If the template is missing, inactive, or a DB error occurs, it falls back
 * seamlessly to the static TypeScript template values supplied by the caller.
 */
export async function renderEmailTemplate(
  templateKey: string,
  variables: Record<string, unknown> = {},
  fallbackSubject: string,
  fallbackHtml: string,
  fallbackText: string,
): Promise<RenderedEmailResult> {
  try {
    if (process.env.DATABASE_URL) {
      const dbTemplate = await prisma.emailTemplate.findUnique({
        where: { key: templateKey },
      });

      if (dbTemplate && dbTemplate.isActive) {
        const subject = interpolateVariables(dbTemplate.subject, variables) || fallbackSubject;
        const html = interpolateVariables(dbTemplate.htmlBody, variables) || fallbackHtml;
        const text = interpolateVariables(dbTemplate.textBody, variables) || fallbackText;

        return {
          subject,
          html,
          text,
          source: "DATABASE",
        };
      }
    }
  } catch (error) {
    console.error(
      `[templateRenderer] Failed to load DB template '${templateKey}', using fallback:`,
      error instanceof Error ? error.message : error,
    );
  }

  return {
    subject: fallbackSubject,
    html: fallbackHtml,
    text: fallbackText,
    source: "FALLBACK",
  };
}
