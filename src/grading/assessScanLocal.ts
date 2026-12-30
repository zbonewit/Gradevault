export interface ScanAssessmentDraft {
  title?: string;
  category?: "TCG" | "SPORTS";
  frontCentering?: { horizontalMax: number; verticalMax: number };
  backCentering?: { horizontalMax: number; verticalMax: number };
  scores?: {
    centering: number;
    corners: number;
    edges: number;
    surface: number;
  };
  defects?: {
    cornersNotes: string;
    edgesNotes: string;
    surfaceNotes: string;
    defectTags: string[];
    dealbreakers: string[];
  };
  confidenceNotes?: string;
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

function clampScore(n: unknown, fallback = 8): number {
  const num = typeof n === "number" ? n : Number(n);
  if (Number.isNaN(num)) return fallback;
  return Math.max(1, Math.min(10, Math.round(num * 2) / 2));
}

function clampRatio(n: unknown, fallback = 55): number {
  const num = typeof n === "number" ? n : Number(n);
  if (Number.isNaN(num)) return fallback;
  return Math.max(50, Math.min(95, Math.round(num)));
}

function extractJsonObject(raw: string): Record<string, unknown> {
  const cleaned = raw
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1) {
    throw new Error("Local vision model did not return JSON.");
  }
  return JSON.parse(cleaned.slice(start, end + 1));
}

export async function assessScanLocal(params: {
  endpointUrl: string; // e.g. [http://127.0.0.1:8080/v1/chat/completions](http://127.0.0.1:8080/v1/chat/completions)
  model?: string;
  frontFile: File;
  backFile?: File | null;
}): Promise<ScanAssessmentDraft> {
  const frontUrl = await fileToDataUrl(params.frontFile);
  const backUrl = params.backFile ? await fileToDataUrl(params.backFile) : null;

  const content: Array<Record<string, unknown>> = [
    {
      type: "text",
      text: [
        "Inspect this trading card scan for pre-grading screening.",
        "Return ONLY valid JSON with this exact shape:",
        '{ "title": string, "category": "TCG" | "SPORTS",',
        '  "frontCentering": { "horizontalMax": 50-95, "verticalMax": 50-95 },',
        '  "backCentering": { "horizontalMax": 50-95, "verticalMax": 50-95 },',
        '  "scores": { "centering": 1-10, "corners": 1-10, "edges": 1-10, "surface": 1-10 },',
        '  "defects": { "cornersNotes": string, "edgesNotes": string, "surfaceNotes": string, "defectTags": string[], "dealbreakers": string[] },',
        '  "confidenceNotes": string }',
        "Be conservative when glare, sleeves, or low resolution obscure details.",
      ].join("\n"),
    },
    { type: "image_url", image_url: { url: frontUrl } },
  ];

  if (backUrl) {
    content.push({ type: "image_url", image_url: { url: backUrl } });
  }

  const res = await fetch(params.endpointUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: params.model || "local-vlm",
      temperature: 0.1,
      messages: [{ role: "user", content }],
    }),
  });

  if (!res.ok) {
    throw new Error(`Vision server error (${res.status})`);
  }

  const payload = await res.json();
  const rawText =
    payload?.choices?.[0]?.message?.content ??
    payload?.content ??
    "";
  const parsed = extractJsonObject(String(rawText));

  const front = (parsed.frontCentering || {}) as Record<string, unknown>;
  const back = (parsed.backCentering || {}) as Record<string, unknown>;
  const scores = (parsed.scores || {}) as Record<string, unknown>;
  const defects = (parsed.defects || {}) as Record<string, unknown>;

  return {
    title: typeof parsed.title === "string" && parsed.title.trim() ? parsed.title.trim() : undefined,
    category: parsed.category === "SPORTS" ? "SPORTS" : "TCG",
    frontCentering: {
      horizontalMax: clampRatio(front.horizontalMax, 55),
      verticalMax: clampRatio(front.verticalMax, 55),
    },
    backCentering: {
      horizontalMax: clampRatio(back.horizontalMax, 60),
      verticalMax: clampRatio(back.verticalMax, 60),
    },
    scores: {
      centering: clampScore(scores.centering, 8.5),
      corners: clampScore(scores.corners, 8.5),
      edges: clampScore(scores.edges, 8.5),
      surface: clampScore(scores.surface, 8.5),
    },
    defects: {
      cornersNotes: String(defects.cornersNotes || ""),
      edgesNotes: String(defects.edgesNotes || ""),
      surfaceNotes: String(defects.surfaceNotes || ""),
      defectTags: Array.isArray(defects.defectTags) ? defects.defectTags.map(String) : [],
      dealbreakers: Array.isArray(defects.dealbreakers) ? defects.dealbreakers.map(String) : [],
    },
    confidenceNotes: typeof parsed.confidenceNotes === "string" ? parsed.confidenceNotes : undefined,
  };
}
