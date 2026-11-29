import "dotenv/config";
import fs from "node:fs";

const key = process.env.NVIDIA_API_KEY;
const base = (process.env.NVIDIA_BASE_URL || "https://integrate.api.nvidia.com/v1").replace(/\/$/, "");
const model = process.env.NVIDIA_MODEL || "minimaxai/minimax-m3.1-flash";

const img = fs.readFileSync("public/logo.jpg");
const dataUrl = `data:image/jpeg;base64,${img.toString("base64")}`;
console.log("model:", model);
console.log("image bytes:", img.length);

const res = await fetch(`${base}/chat/completions`, {
  method: "POST",
  headers: {
    Authorization: `Bearer ${key}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    model,
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: "What single letter is shown in this image? Answer with just the letter." },
          { type: "image_url", image_url: { url: dataUrl } },
        ],
      },
    ],
    max_tokens: 32,
    temperature: 0,
    chat_template_kwargs: { thinking: false },
  }),
});

console.log("status:", res.status);
const text = await res.text();
console.log("response:", text.slice(0, 600));
