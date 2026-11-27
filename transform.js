// /api/transform — turns an uploaded photo into a Santa-inspired Christmas portrait.
//
// Privacy: the photo lives only in this function's memory for the length of one
// request. It is never written to disk, a database, or logs, and the response is
// marked no-store so browsers and CDNs don't cache it.
//
// Providers (pick with IMAGE_PROVIDER, or it's chosen from whichever key is set):
//   gemini  -> Google Gemini image editing  (GEMINI_API_KEY)
//   openai  -> OpenAI image edits endpoint  (OPENAI_API_KEY)

const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // after client-side resizing photos are ~0.3–1 MB
const PROVIDER_TIMEOUT_MS = 110_000;

const PROMPT = `Transform this photograph into a premium, photorealistic Christmas portrait.

IDENTITY — most important: keep every person exactly recognisable. Preserve their face shape, facial features, skin tone, eye colour, hairline, hairstyle, age, expression, glasses, facial hair and any distinctive marks. Do not beautify, slim, age, de-age or change their ethnicity. Keep the original head pose and camera angle. Do NOT add a fake white beard or anything that covers the face.

OUTFIT: dress each person in an elegant red velvet Santa coat with plush white fur trim on the collar, cuffs and front, polished gold buttons and a black leather belt with a gold buckle, plus a matching red Santa hat with a white fur band and a soft white pom-pom, sitting naturally on their hair.

SCENE: replace the background with a magical, cosy Christmas setting — gently falling snow, a beautifully decorated Christmas tree, glowing warm fairy lights rendered as soft golden bokeh, red and gold ornaments and wrapped presents, in deep red, forest green, champagne gold and white tones.

STYLE: high-end professional portrait photography, 85mm lens, shallow depth of field, soft warm key light with a gentle rim light, natural skin texture, rich colour grading, sharp focus on the face, magazine-quality retouching that still looks real. No text, no logos, no watermarks, no borders.`;

// ---------- helpers ----------

function send(res, status, body) {
  res.status(status).json(body);
}

function clientIp(req) {
  const fwd = req.headers["x-forwarded-for"];
  if (typeof fwd === "string" && fwd.length) return fwd.split(",")[0].trim();
  return req.headers["x-real-ip"] || req.socket?.remoteAddress || "unknown";
}

function sniffMime(buf) {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return "image/png";
  if (buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  return null;
}

class HttpError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

// ---------- abuse protection ----------
// A public link + a paid API key needs limits. With Upstash Redis configured the
// limits are shared across all serverless instances; without it they fall back
// to a best-effort per-instance memory counter.

const memoryHits = new Map();

async function redis(cmd) {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  const r = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(cmd),
  });
  if (!r.ok) throw new Error(`Redis ${r.status}`);
  return (await r.json()).result;
}

async function countHit(key, windowSeconds) {
  if (process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN) {
    const n = await redis(["INCR", key]);
    if (n === 1) await redis(["EXPIRE", key, String(windowSeconds)]);
    return n;
  }
  const now = Date.now();
  const entry = memoryHits.get(key);
  if (!entry || entry.reset < now) {
    memoryHits.set(key, { n: 1, reset: now + windowSeconds * 1000 });
    return 1;
  }
  entry.n += 1;
  return entry.n;
}

async function enforceLimits(ip) {
  const perHour = Number(process.env.RATE_LIMIT_PER_HOUR || 5);
  const perDay = Number(process.env.DAILY_GENERATION_LIMIT || 0); // 0 = no global cap
  try {
    const ipHits = await countHit(`xmas:ip:${ip}`, 3600);
    if (ipHits > perHour) {
      throw new HttpError(429, "You've made several portraits already. Please try again in an hour.", "rate_limited");
    }
    if (perDay > 0) {
      const day = new Date().toISOString().slice(0, 10);
      const total = await countHit(`xmas:day:${day}`, 26 * 3600);
      if (total > perDay) {
        throw new HttpError(429, "Santa's workshop has reached today's limit. Please come back tomorrow.", "daily_limit");
      }
    }
  } catch (err) {
    if (err instanceof HttpError) throw err;
    console.error("Rate limiter unavailable:", err.message); // fail open, don't block guests
  }
}

// ---------- providers ----------

async function transformWithGemini(buf, mime) {
  const model = process.env.GEMINI_IMAGE_MODEL || "gemini-2.5-flash-image";
  const r = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: "POST",
      signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
      headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY },
      body: JSON.stringify({
        contents: [{ parts: [{ text: PROMPT }, { inline_data: { mime_type: mime, data: buf.toString("base64") } }] }],
        generationConfig: { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: "3:4" } },
      }),
    }
  );
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    console.error("Gemini error", r.status, data?.error?.status, data?.error?.message);
    if (r.status === 429) throw new HttpError(503, "The magic workshop is very busy. Please try again in a minute.", "provider_busy");
    if (r.status === 400) throw new HttpError(422, "This photo couldn't be transformed. Please try a different, clear photo of a face.", "provider_rejected");
    throw new HttpError(502, "The image service had a problem. Please try again.", "provider_error");
  }
  if (data?.promptFeedback?.blockReason) {
    throw new HttpError(422, "This photo can't be transformed. Please upload a clear, everyday photo of a person.", "blocked");
  }
  const parts = data?.candidates?.[0]?.content?.parts || [];
  const img = parts.map((p) => p.inlineData || p.inline_data).find((d) => d?.data);
  if (!img) {
    console.error("Gemini returned no image; finishReason:", data?.candidates?.[0]?.finishReason);
    throw new HttpError(422, "No portrait came back for this photo. Please try a clearer, front-facing photo.", "no_image");
  }
  return `data:${img.mimeType || img.mime_type || "image/png"};base64,${img.data}`;
}

async function transformWithOpenAI(buf, mime) {
  const model = process.env.OPENAI_IMAGE_MODEL || "gpt-image-1";
  const form = new FormData();
  const ext = mime.split("/")[1];
  form.append("model", model);
  form.append("image", new Blob([buf], { type: mime }), `photo.${ext}`);
  form.append("prompt", PROMPT);
  form.append("size", "1024x1536");
  form.append("quality", process.env.OPENAI_IMAGE_QUALITY || "high");
  form.append("output_format", "jpeg");
  form.append("output_compression", "90");
  const fidelity = process.env.OPENAI_INPUT_FIDELITY ?? "high"; // set to "" for models that don't support it
  if (fidelity) form.append("input_fidelity", fidelity);

  const r = await fetch("https://api.openai.com/v1/images/edits", {
    method: "POST",
    signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
    headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
    body: form,
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    const code = data?.error?.code;
    console.error("OpenAI error", r.status, code, data?.error?.message);
    if (code === "moderation_blocked") {
      throw new HttpError(422, "This photo can't be transformed. Please upload a clear, everyday photo of a person.", "blocked");
    }
    if (r.status === 429) throw new HttpError(503, "The magic workshop is very busy. Please try again in a minute.", "provider_busy");
    if (r.status === 400) throw new HttpError(422, "This photo couldn't be transformed. Please try a different, clear photo of a face.", "provider_rejected");
    throw new HttpError(502, "The image service had a problem. Please try again.", "provider_error");
  }
  const b64 = data?.data?.[0]?.b64_json;
  if (!b64) throw new HttpError(422, "No portrait came back for this photo. Please try a clearer photo.", "no_image");
  return `data:image/jpeg;base64,${b64}`;
}

function pickProvider() {
  const choice = (process.env.IMAGE_PROVIDER || "").toLowerCase();
  if (choice === "gemini" && process.env.GEMINI_API_KEY) return transformWithGemini;
  if (choice === "openai" && process.env.OPENAI_API_KEY) return transformWithOpenAI;
  if (!choice && process.env.GEMINI_API_KEY) return transformWithGemini;
  if (!choice && process.env.OPENAI_API_KEY) return transformWithOpenAI;
  return null;
}

// ---------- handler ----------

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  res.setHeader("X-Content-Type-Options", "nosniff");

  try {
    if (req.method !== "POST") {
      res.setHeader("Allow", "POST");
      throw new HttpError(405, "Method not allowed.", "method");
    }

    // Optional: only accept requests coming from your own site.
    const allowed = (process.env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean);
    if (allowed.length && !allowed.includes(req.headers.origin)) {
      throw new HttpError(403, "Requests from this site aren't allowed.", "origin");
    }

    const transform = pickProvider();
    if (!transform) {
      console.error("No image API key configured (set GEMINI_API_KEY or OPENAI_API_KEY).");
      throw new HttpError(500, "The portrait service isn't set up yet. Please tell the site owner.", "not_configured");
    }

    const { image, consent } = req.body || {};
    if (consent !== true) {
      throw new HttpError(400, "Please confirm you have permission to use this photo.", "consent");
    }
    if (typeof image !== "string") throw new HttpError(400, "No photo was received. Please choose a photo.", "missing");

    const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(image);
    if (!match) throw new HttpError(415, "Please upload a JPG, PNG or WebP photo.", "type");

    const buf = Buffer.from(match[2], "base64");
    if (buf.length > MAX_IMAGE_BYTES) throw new HttpError(413, "That photo is too large. Please choose one under 4 MB.", "size");
    const realMime = sniffMime(buf);
    if (!realMime || realMime !== match[1]) throw new HttpError(415, "That file doesn't look like a valid photo.", "type");

    await enforceLimits(clientIp(req));

    const portrait = await transform(buf, realMime);
    send(res, 200, { image: portrait });
  } catch (err) {
    if (err instanceof HttpError) return send(res, err.status, { error: err.message, code: err.code });
    if (err?.name === "TimeoutError" || err?.name === "AbortError") {
      return send(res, 504, { error: "The transformation took too long. Please try again.", code: "timeout" });
    }
    console.error("Unexpected error:", err?.message); // never log the photo itself
    send(res, 500, { error: "Something went wrong while creating your portrait. Please try again.", code: "server" });
  }
}
