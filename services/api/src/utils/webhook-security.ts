export function validateAllowedWebhookUrl(
  value: string
): string {
  let url: URL;

  try {
    url = new URL(value);
  } catch {
    throw new Error("Invalid webhook URL.");
  }

  if (url.username || url.password) {
    throw new Error(
      "Webhook URL credentials are not allowed."
    );
  }

  if (url.hash) {
    throw new Error(
      "Webhook URL fragments are not allowed."
    );
  }

  const allowedOrigins = new Set(
    (process.env.WEBHOOK_ALLOWED_ORIGINS || "")
      .split(",")
      .map((entry) => entry.trim())
      .filter(Boolean)
  );

  const localDevelopment =
    process.env.NODE_ENV === "development" &&
    url.protocol === "http:" &&
    ["localhost", "127.0.0.1"].includes(url.hostname);

  if (
    url.protocol !== "https:" &&
    !localDevelopment
  ) {
    throw new Error(
      "Webhook destinations must use HTTPS."
    );
  }

  if (!allowedOrigins.has(url.origin)) {
    throw new Error(
      "Webhook destination is not approved."
    );
  }

  return url.toString();
}