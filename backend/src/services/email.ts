// Simple email service stub. Replace with real provider integration (e.g. Nodemailer, SES, SendGrid) later.
export interface EmailOptions {
  to: string;
  subject: string;
  html?: string;
  text?: string;
}

export async function sendEmail(options: EmailOptions): Promise<{ success: boolean }>{
  // In development just log. In production, wire up real email transport.
  console.log(`✉️  Email (stub) -> ${options.to}: ${options.subject}`);
  return { success: true };
}

export default { sendEmail };
