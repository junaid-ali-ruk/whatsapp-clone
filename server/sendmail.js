import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

function loadEnvFromFile(filePath) {
  if (!existsSync(filePath)) {
    return;
  }

  const content = readFileSync(filePath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) {
      continue;
    }

    const eqIndex = line.indexOf("=");
    if (eqIndex <= 0) {
      continue;
    }

    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

loadEnvFromFile(resolve(process.cwd(), ".env"));
loadEnvFromFile(resolve(process.cwd(), "server/.env"));

const apiKey = process.env.RESEND_API_KEY;
const from = "OpenMessage <no-reply@resend.dev>";
const to = process.argv[2] || process.env.TEST_EMAIL_TO || process.env.TEST_EMAIL;

if (!apiKey) {
  console.error("Missing RESEND_API_KEY in env.");
  process.exit(1);
}

if (!to) {
  console.error("Usage: bun run sendmail.js you@example.com");
  console.error("Or set TEST_EMAIL_TO in env.");
  process.exit(1);
}

const response = await fetch("https://api.resend.com/emails", {
  method: "POST",
  headers: {
    Authorization: `Bearer ${apiKey}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    from,
    to,
    subject: "Hi",
    text: "Hi",
  }),
});

const data = await response.json().catch(() => ({}));

if (!response.ok) {
  console.error("Send failed:", response.status, data);
  process.exit(1);
}

console.log("Email sent:", data);
