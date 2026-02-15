module.exports = async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  return res.status(200).json({
    status: "ok",
    service: "vercel-api",
    timestamp: new Date().toISOString(),
    hasJudgeApiKey: Boolean(process.env.JUDGE0_API_KEY),
  });
};
