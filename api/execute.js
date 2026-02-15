const axios = require("axios");

const JUDGE0_HOST = "judge0-ce.p.rapidapi.com";
const JUDGE0_URL = `https://${JUDGE0_HOST}`;
const JUDGE0_API_KEY = process.env.JUDGE0_API_KEY;
const JUDGE0_POLL_INTERVAL_MS = 1200;
const JUDGE0_MAX_POLLS = 25;

function getLanguageId(language) {
  switch (language) {
    case "javascript":
      return 63;
    case "python":
      return 71;
    case "java":
      return 62;
    case "c_cpp":
      return 54;
    case "typescript":
      return 74;
    case "golang":
      return 60;
    case "html":
      return 76;
    default:
      return 63;
  }
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function judgeHeaders() {
  return {
    "content-type": "application/json",
    "X-RapidAPI-Host": JUDGE0_HOST,
    "X-RapidAPI-Key": JUDGE0_API_KEY,
  };
}

async function executeCode(language, code) {
  const createResponse = await axios.request({
    method: "POST",
    url: `${JUDGE0_URL}/submissions`,
    params: { base64_encoded: "true", fields: "*" },
    headers: judgeHeaders(),
    timeout: 15000,
    data: {
      language_id: getLanguageId(language),
      source_code: Buffer.from(code).toString("base64"),
    },
  });

  const token = createResponse.data.token;
  for (let i = 0; i < JUDGE0_MAX_POLLS; i += 1) {
    await wait(JUDGE0_POLL_INTERVAL_MS);
    const resultResponse = await axios.get(
      `${JUDGE0_URL}/submissions/${token}?base64_encoded=true`,
      { headers: judgeHeaders(), timeout: 15000 }
    );
    if (resultResponse.data?.status?.id > 2) {
      return resultResponse.data;
    }
  }

  const timeoutError = new Error("Execution timed out");
  timeoutError.statusCode = 504;
  throw timeoutError;
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  if (!JUDGE0_API_KEY) {
    return res.status(500).json({ error: "Missing JUDGE0_API_KEY on server." });
  }

  const { language, code } = req.body || {};
  if (typeof code !== "string" || code.length === 0) {
    return res.status(400).json({ error: "Code is required." });
  }

  try {
    const result = await executeCode(language, code);
    return res.status(200).json(result);
  } catch (error) {
    const status = error.statusCode || 500;
    const payload = error.response?.data;
    console.error("Execution error:", payload || error.message);
    return res.status(status).json({
      error: status === 504 ? "Execution timed out." : "Failed to execute code.",
    });
  }
};
