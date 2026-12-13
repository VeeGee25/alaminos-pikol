// Notification email, styled like supabase/templates/*.html (inline styles
// for email clients; colors mirror the design tokens in app/globals.css).

interface EmailContent {
  appName: string;
  title: string;
  body: string;
  url: string;
  settingsUrl: string;
  /** Button text; defaults to "Open in <app>". */
  cta?: string;
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export function emailHtml({ appName, title, body, url, settingsUrl, cta }: EmailContent): string {
  return `<div style="font-family: Arial, Helvetica, sans-serif; background: #faf6ec; padding: 24px; color: #1c2421;">
  <div style="max-width: 480px; margin: 0 auto; background: #fffdf7; border: 1px solid #e8e1cf; border-radius: 16px; padding: 24px;">
    <p style="margin: 0 0 16px; font-size: 14px; font-weight: bold; color: #1f6b45;">${escapeHtml(appName)}</p>
    <h1 style="margin: 0 0 12px; font-size: 20px; color: #1c2421;">${escapeHtml(title)}</h1>
    <p style="margin: 0 0 24px; line-height: 1.5;">${escapeHtml(body)}</p>
    <p style="margin: 0 0 24px;">
      <a href="${escapeHtml(url)}"
         style="display: inline-block; background: #1f6b45; color: #ffffff; text-decoration: none; font-weight: bold; padding: 12px 20px; border-radius: 12px;">
        ${escapeHtml(cta ?? `Open in ${appName}`)}
      </a>
    </p>
    <p style="margin: 0; font-size: 13px; color: #5f6b64;">
      You get these emails because of activity on your account.
      <a href="${escapeHtml(settingsUrl)}" style="color: #1f6b45;">Notification settings</a>
    </p>
  </div>
</div>`;
}

export function emailText({ appName, title, body, url, settingsUrl, cta }: EmailContent): string {
  return `${title}\n\n${body}\n\n${cta ?? `Open in ${appName}`}: ${url}\n\nNotification settings: ${settingsUrl}\n`;
}
