import type { VercelRequest, VercelResponse } from "@vercel/node";
import { createOtp, isValidEmail } from "../_lib/auth.js";
import { sendOtpEmail } from "../_lib/email.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed." });
  }
  const email = String(req.body?.email ?? "")
    .trim()
    .toLowerCase();
  if (!isValidEmail(email)) {
    return res.status(400).json({ error: "Enter a valid email address." });
  }
  const code = await createOtp(email);
  try {
    await sendOtpEmail(email, code);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not send the code.";
    return res.status(503).json({ error: message });
  }
  return res.status(200).json({ ok: true });
}
