module.exports = async (req, res) => {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const { word } = req.body;

    if (!word) {
      return res.status(400).json({ error: "Word is required" });
    }

    const apiKey = process.env.OPENROUTER_API_KEY;

    if (!apiKey) {
      return res.status(500).json({ error: "API Key not configured" });
    }

    const prompt = `
Explain the English word "${word}" with:
1. Meaning
2. Example sentence
3. 3 synonyms (array)
4. 3 antonyms (array)
5. A simple fill-in-the-blank quiz

Return ONLY JSON:
{
  "meaning": "",
  "example": "",
  "synonyms": [],
  "antonyms": [],
  "quiz": {
    "question": "",
    "answer": ""
  }
}`;

    const response = await fetch(
      "https://openrouter.ai/api/v1/chat/completions",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
          "HTTP-Referer": "https://vercel.com",
          "X-Title": "AI Vocabulary Builder",
        },
        body: JSON.stringify({
          model: "openai/gpt-4o-mini",
          messages: [{ role: "user", content: prompt }],
          temperature: 0.5,
        }),
      },
    );

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json({
        error: data.error?.message || "OpenRouter API Error",
      });
    }

    const aiText = data.choices[0].message.content;
    const jsonMatch = aiText.match(/\{[\s\S]*\}/);

    if (!jsonMatch) {
      throw new Error("Invalid AI response");
    }

    return res.status(200).json(JSON.parse(jsonMatch[0]));
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      error: error.message || "Server Error",
    });
  }
};
