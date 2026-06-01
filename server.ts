import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Initialize server-side Gemini securely
  const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      }
    }
  });

  // Body parser with size limits for uploading images
  app.use(express.json({ limit: "15mb" }));

  // API Route - Leaf Image Identification
  app.post("/api/analyze-leaf", async (req, res) => {
    try {
      const { imageBase64 } = req.body;
      if (!imageBase64) {
        return res.status(400).json({ error: "No image provided" });
      }

      // Strip any base64 metadata header if present
      const cleanBase64 = imageBase64.replace(/^data:image\/\w+;base64,/, "");

      // Execute Gemini reference-based visual analysis on the uploaded leaf picture
      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: [
          {
            inlineData: {
              data: cleanBase64,
              mimeType: "image/jpeg",
            },
          },
          {
            text: `You are a high-fidelity laboratory-grade plant scanner specializing in five specific tree species of the Green Protein Project.
You must perform reference comparison matching on the uploaded foliage image.

YOUR EXCLUSIVE SUPPORTED TARGET TREE SPECIES (DO NOT classify as any other plant species):
1. sycamore (الجميز)
2. fig (التين)
3. mulberry (التوت)
4. peach (الخوخ)
5. apricot (المشمش)

---

PART 1: RIGOROUS IMAGE VALIDATION
Analyze the image context first. You MUST reject the image and set "isValid" to false if:
- It is too blurry, out of focus, or holds low-resolution detail representing a poor signal.
- The lighting is extremely poor, dark, or over-exposed.
- Multiple overlapping leaves of DIFFERENT kinds are visible. For sycamore, fig, mulberry, and apricot, we require a single-leaf. For Peach (الخوخ), a branch cluster of multiple narrow, elongated parallel lanceolate leaves is perfectly normal and should NOT be rejected.
- The leaf margins/edges are heavily cropped, incomplete, or truncated by the frame.
- There is excessive background clutter obscuring the outline boundary.
- The image does not contain any botanical plant leaf.

If validation checks fail, you MUST return "isValid": false with detailed human-actionable error messages.
Error message requirements:
- "Please upload a clear single-leaf image." (or similar clear instructions for centering).
- Corresponding Arabic error translation starting with "برجاء رفع صورة واضحة لورقة شجر واحدة ومكتملة حوافها...".

---

PART 2: REFERENCE-BASED GEOMETRY MATCHING
If valid, perform "scientific visual matching" against preloaded botanical reference examples of our tree database in any fresh/dry state or camera angle. Compare strictly with these scientific dimensions:

- Sycamore (الجميز) Reference Standard:
  - Shape: Large, broad star-like palmately lobed leaf (similar to a maple), thick prominent ribs.
  - Geometry details: Typically 3 to 5 lobes, coarse wavy-dentate (saw-tooth) edges, aspect ratio approx. 1.2:1 (width-to-length). Large leaf.
- Fig (التين) Reference Standard:
  - Shape: Very deeply hand-shaped or irregular lobed with extremely deep sinuses. Very distinctive.
  - Geometry details: Heavy, thick corrugated fibrous structure with 3 to 5 deep lobes, smooth or slightly wavy crenate fingers, aspect ratio approx. 1.0:1.
- Mulberry (التوت) Reference Standard:
  - Shape: Ovate or heart-shaped with fine serrated edges, often asymmetric leaf base.
  - Geometry details: Heart-shaped, highly textured vein lines from a single basal junction, sharp saw-like teeth on margins, aspect ratio approx. 1.3:1.
- Peach (الخوخ) Reference Standard:
  - Shape: Narrow elongated ribbon-like or needle-like lanceolate shape, finely serrulated margins, extremely pointed distinct tip.
  - Geometry details: Sleek, narrow ribbon-shape, finely serrulate needle-point margins, aspect ratio approx. 3.5:1. Note: Peach leaves may appear as multiple narrow leaves growing along a main central twig/branch, or clustered together. If the image features long, narrow leaf shapes with very high width-to-length ratio, or a branch of narrow pointed leaves, classify it as peach immediately. Always keep validation "isValid" as true for such clusters of peach leaves!
- Apricot (المشمش) Reference Standard:
  - Shape: Rounded heart-like (broadly ovate/cordate) shape, medium width, soft edges.
  - Geometry details: Almost circular base with a sudden short sharply pointed tip, soft serrulate/crenate margins, aspect ratio approx. 1.1:1.

Shape, silhouette, aspect ratio, edges, and vein direction analysis MUST matter more than color. Identify which of these 5 ids matches. Peach is narrow and long (aspect ratio > 3.0:1). Always check for this.

Return your scientific analysis in a strictly structured JSON format:

JSON schema:
{
  "isValid": true,
  "validationErrorEn": "",
  "validationErrorAr": "",
  "identifiedId": "sycamore" | "fig" | "mulberry" | "peach" | "apricot",
  "calculatedConfidence": number, // integer percentage matching accuracy between 65 and 100
  "extractedGeometry": {
    "aspectRatio": "string (e.g., '1.2:1' or '3.5:1')",
    "lobes": number, // count of lobes
    "edges": "string describing edges",
    "symmetry": "string",
    "veinPattern": "string"
  },
  "reasoningEn": "Precise botanical reason in English comparing the observed silhouette aspect ratio (e.g. narrow elongated, round heart, maple-lobed), dentate/serration edges, and main radiating veins with reference standards.",
  "reasoningAr": "الشرح العلمي الدقيق باللغة العربية لمطابقة معالم وهندسة الورقة المرفوعة مع تفاصيل العينة القياسية المختبرية."
}`,
          },
        ],
        config: {
          responseMimeType: "application/json",
        },
      });

      const text = response.text || "{}";
      const data = JSON.parse(text.trim());
      res.json(data);
    } catch (error: any) {
      console.error("Error during leaf image analysis:", error);
      res.status(500).json({ error: error.message || "Visual analysis failed" });
    }
  });

  // API Route - ChatAssistant Proxy
  app.post("/api/chat", async (req, res) => {
    try {
      const { systemInstruction, messages, model, temperature } = req.body;

      const response = await ai.models.generateContent({
        model: model || "gemini-3.1-pro-preview",
        contents: messages,
        config: {
          systemInstruction,
          temperature: temperature !== undefined ? temperature : 0.7,
        },
      });

      res.json({ text: response.text });
    } catch (error: any) {
      console.error("Error during chat proxy:", error);
      res.status(500).json({ error: error.message || "Failed to generate chat response" });
    }
  });

  // Vite development or production middleware integration
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
