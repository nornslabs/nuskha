#!/usr/bin/env node
// Send sample tool-call POST payloads to a smee.io proxy URL (or local /api/tools/<name>).
//
// Usage:
//   node scripts/tools/send-smee.mjs request_refill
//   node scripts/tools/send-smee.mjs all
//   TOOL_SECRET=your-secret node scripts/tools/send-smee.mjs log_reading --url https://smee.io/0lVy5imhpkEf4B6Y
//   node scripts/tools/send-smee.mjs request_refill --url http://localhost:3000/api/tools/request_refill --scan-id <uuid>

const DEFAULT_SMEE_URL = "https://smee.io/0lVy5imhpkEf4B6Y";

const SAMPLE_PAYLOADS = {
  request_refill: {
    medicine: "Metformin 500 mg",
    quantity: "30 tablets",
  },
  set_reminder_time: {
    time: "09:30",
  },
  report_side_effect: {
    medicine: "Metformin",
    symptom: "Mild nausea after breakfast",
  },
  book_lab_test: {
    test: "HbA1c",
    date: "2026-12-30",
    confirmed: true,
  },
  check_price: {
    medicine: "Telma 40",
  },
  log_reading: {
    kind: "bp",
    value: "124/82",
  },
  escalate_emergency: {
    reason: "Patient reported chest pain during call",
  },
};

function parseArgs(argv) {
  const args = argv.slice(2);
  let tool = "request_refill";
  let url = DEFAULT_SMEE_URL;
  let callAttemptId = process.env.CALL_ATTEMPT_ID || "";
  let scanId = process.env.SCAN_ID || "";

  for (let i = 0; i < args.length; i += 1) {
    const token = args[i];
    if (token === "--url" && args[i + 1]) {
      url = args[++i];
    } else if (token === "--call-attempt-id" && args[i + 1]) {
      callAttemptId = args[++i];
    } else if (token === "--scan-id" && args[i + 1]) {
      scanId = args[++i];
    } else if (!token.startsWith("--")) {
      tool = token;
    }
  }
  return { tool, url, callAttemptId, scanId };
}

async function sendOne(name, { url, callAttemptId, scanId }) {
  const basePayload = SAMPLE_PAYLOADS[name];
  if (!basePayload) {
    console.error(`Unknown tool "${name}". Available: ${Object.keys(SAMPLE_PAYLOADS).join(", ")}, all`);
    process.exitCode = 1;
    return;
  }

  const body = {
    ...basePayload,
    ...(callAttemptId ? { call_attempt_id: callAttemptId } : {}),
    ...(scanId ? { scan_id: scanId } : {}),
  };

  const headers = {
    "content-type": "application/json",
    "x-tool-name": name,
  };
  if (process.env.TOOL_SECRET) {
    headers["x-tool-secret"] = process.env.TOOL_SECRET;
  }

  const res = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
  const text = await res.text();
  console.log(`[${name}] -> ${url} :: HTTP ${res.status}`);
  if (text) console.log(text.slice(0, 300));
}

async function main() {
  const opts = parseArgs(process.argv);
  const targets = opts.tool === "all" ? Object.keys(SAMPLE_PAYLOADS) : [opts.tool];
  for (const name of targets) {
    await sendOne(name, opts);
  }
}

main().catch((error) => {
  console.error("Failed to send tool call:", error);
  process.exit(1);
});
