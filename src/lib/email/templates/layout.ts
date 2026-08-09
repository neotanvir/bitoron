/**
 * Shared wrapper for all transactional emails — single place for branding
 * (colors match `docs/ui-guidelines.md`'s palette) so individual templates
 * only supply their own body content.
 */

/** Escapes a string for safe interpolation into HTML email markup. Any
 * user-supplied value (name, store name, order note, ...) must go through
 * this before being placed in `bodyHtml`. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const BRAND_PRIMARY = "#c2410c";
const BRAND_INK = "#14181f";
const BRAND_MUTED = "#6b7280";
const BRAND_BORDER = "#e5e7eb";

export interface EmailLayoutParams {
  /** Short summary shown by email clients in the inbox preview line. */
  previewText: string;
  /** Body markup — already-escaped/trusted HTML, inserted as-is. */
  bodyHtml: string;
}

export function emailLayout({ previewText, bodyHtml }: EmailLayoutParams): string {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Bitoron.bd</title>
  </head>
  <body style="margin:0;padding:0;background-color:#f4f4f5;font-family:Arial,Helvetica,sans-serif;">
    <div style="display:none;max-height:0;overflow:hidden;">${escapeHtml(previewText)}</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f4f4f5;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background-color:#ffffff;border-radius:16px;overflow:hidden;border:1px solid ${BRAND_BORDER};">
            <tr>
              <td style="padding:24px 32px;border-bottom:1px solid ${BRAND_BORDER};">
                <span style="font-size:18px;font-weight:800;color:${BRAND_INK};letter-spacing:-0.02em;">
                  BITORON<span style="color:${BRAND_PRIMARY};">.BD</span>
                </span>
              </td>
            </tr>
            <tr>
              <td style="padding:32px;color:${BRAND_INK};font-size:14px;line-height:1.6;">
                ${bodyHtml}
              </td>
            </tr>
            <tr>
              <td style="padding:20px 32px;border-top:1px solid ${BRAND_BORDER};color:${BRAND_MUTED};font-size:12px;line-height:1.5;">
                <p style="margin:0;">Bitoron.bd &middot; Dhaka, Bangladesh</p>
                <p style="margin:4px 0 0;">Need help? Contact <a href="mailto:info@bitoron.bd" style="color:${BRAND_PRIMARY};">info@bitoron.bd</a></p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

/** Shared button markup for templates — a plain `<a>` styled as a button; table-based email HTML has no reliable `<button>` support across clients. */
export function emailButton(label: string, url: string): string {
  return `<a href="${url}" style="display:inline-block;margin-top:8px;padding:12px 24px;background-color:${BRAND_PRIMARY};color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;border-radius:9999px;">${escapeHtml(label)}</a>`;
}
