module.exports = async (req, res) => {
  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Method not allowed",
    });
  }

  try {
    const { word } = req.body;

    if (!word || !word.trim()) {
      return res.status(400).json({
        error: "Word is required",
      });
    }

    const apiKey = process.env.OPENROUTER_API_KEY;

    if (!apiKey) {
      return res.status(500).json({
        error: "API Key not configured",
      });
    }

    const prompt = `
Explain the English word "${word}" with:

1. Simple meaning
2. One example sentence
3. Exactly 3 synonyms
4. Exactly 3 antonyms
5. A simple fill-in-the-blank quiz

Return ONLY valid JSON:
{
  "meaning": "",
  "example": "",
  "synonyms": [],
  "antonyms": [],
  "quiz": {
    "question": "",
    "answer": ""
  }
}
`;

    const response = await fetch(
      "https://openrouter.ai/api/v1/chat/completions",
      {
        method: "POST",

        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
          "HTTP-Referer": "https://ai-vocabulary-builder-nine.vercel.app",
          "X-Title": "AI Vocabulary Builder",
        },

        body: JSON.stringify({
          model: "openai/gpt-4o-mini",

          messages: [
            {
              role: "user",
              content: prompt,
            },
          ],

          temperature: 0.5,

          // Token limit reduced
          max_tokens: 1000,
        }),
      },
    );

    const data = await response.json();

    if (!response.ok) {
      console.error("OpenRouter Error:", data);

      return res.status(response.status).json({
        error: data.error?.message || "OpenRouter API Error",
      });
    }

    const aiText = data.choices?.[0]?.message?.content;

    if (!aiText) {
      throw new Error("Empty AI Response");
    }

    const jsonMatch = aiText.match(/\{[\s\S]*\}/);

    if (!jsonMatch) {
      throw new Error("Invalid AI response");
    }

    const result = JSON.parse(jsonMatch[0]);

    return res.status(200).json(result);
  } catch (error) {
    console.error("Server Error:", error);

    return res.status(500).json({
      error: error.message || "Server Error",
    });
  }
};
