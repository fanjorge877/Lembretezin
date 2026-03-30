import { GoogleGenAI, Type } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export async function extractMemoryFromPhoto(
  base64Image: string,
  spokenText: string
) {
  const mimeType = base64Image.match(/data:(.*?);base64,/)?.[1] || "image/jpeg";
  const base64Data = base64Image.replace(/^data:image\/\w+;base64,/, "");

  const response = await ai.models.generateContent({
    model: "gemini-3.1-flash-preview",
    contents: {
      parts: [
        {
          inlineData: {
            mimeType,
            data: base64Data,
          },
        },
        {
          text: `The user took this photo and said: "${spokenText}". 
          Extract the item being stored and its location from the image and text.
          Return a JSON object with 'item', 'location', and a detailed 'description'.`,
        },
      ],
    },
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          item: {
            type: Type.STRING,
            description: "The name of the item (e.g., 'keys', 'wallet', 'glasses')",
          },
          location: {
            type: Type.STRING,
            description: "Where the item is located (e.g., 'on the kitchen table', 'in the blue drawer')",
          },
          description: {
            type: Type.STRING,
            description: "A detailed description of the item and its location based on the photo and text.",
          },
        },
        required: ["item", "location", "description"],
      },
    },
  });

  const text = response.text;
  if (!text) throw new Error("Failed to extract memory");
  return JSON.parse(text) as { item: string; location: string; description: string };
}

export { ai };
