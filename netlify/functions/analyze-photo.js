// Netlify Function — keeps the Anthropic API key on the server, never in the browser. // The frontend calls /.netlify/functions/analyze-photo instead of api.anthropic.com directly.
exports.handler = async function (event) {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: "Method not allowed" };
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return {
      statusCode: 500,
      body: JSON.stringify({ error: "Server is missing ANTHROPIC_API_KEY. Add it in Netlify → Site settings → Environment variables." })
    };
  }

  let base64;
  try {
    const parsed = JSON.parse(event.body || "{}");
    base64 = parsed.base64;
    if (!base64) throw new Error("no image");
  } catch (e) {
    return { statusCode: 400, body: JSON.stringify({ error: "Missing or invalid image data." }) };
  }

  try {
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01"
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-6",
        max_tokens: 300,
        messages: [{
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: "image/jpeg", data: base64 } },
            { type: "text", text: "You are not a doctor and must not diagnose. Describe only very general, surface-level cosmetic observations about this photo in two sentences maximum. If you notice anything that might warrant medical attention, add one sentence recommending a dermatologist visit without diagnosing." }
          ]
        }]
      })
    });

    if (!response.ok) {
      const errText = await response.text();
      return { statusCode: response.status, body: JSON.stringify({ error: "Anthropic API error", detail: errText }) };
    }

    const data = await response.json();
    const text = (data.content || []).map(b => b.text || "").join(" ").trim();
    return {
      statusCode: 200,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text })
    };
  } catch (err) {
    return { statusCode: 500, body: JSON.stringify({ error: "Server error", detail: String(err) }) };
  }
};
