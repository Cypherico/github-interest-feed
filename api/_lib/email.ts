/**
 * Sign-in codes go out through Resend. The key is optional: without it the
 * route reports that email sign-in is not set up, and guest sign-in keeps
 * working — a fresh project is usable before any email provider exists.
 */

export async function sendOtpEmail(email: string, code: string): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    throw new Error(
      "Email sign-in is not set up on this project yet — continue as a guest instead.",
    );
  }
  const from = process.env.RESEND_FROM || "Gitbook <onboarding@resend.dev>";
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: email,
      subject: "Your Gitbook sign-in code",
      text: `Your Gitbook code is ${code}. It expires in ten minutes. If you did not ask for it, ignore this email.`,
    }),
  });
  if (!response.ok) {
    let detail = `Resend responded with ${response.status}.`;
    try {
      const payload = (await response.json()) as { message?: string };
      if (payload?.message) detail = payload.message;
    } catch {
      // Keep the status line.
    }
    throw new Error(`Could not send the code: ${detail}`);
  }
}
