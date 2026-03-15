import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

type RouteParams = { params: Promise<{ id: string }> };

// POST /api/models/:id/describe-photos
// Generates short text descriptions for each photo via Claude Vision.
// Skips photos that already have descriptions (idempotent).
export async function POST(_request: Request, { params }: RouteParams) {
  const { id } = await params;
  const db = getDb();
  const apiKey = process.env.CLAUDE_API_KEY;

  if (!apiKey) {
    return NextResponse.json({ error: "CLAUDE_API_KEY not configured" }, { status: 500 });
  }

  const model = db.prepare("SELECT id, name, photos, photo_descriptions FROM models WHERE id = ?").get(id) as
    | { id: string; name: string; photos: string; photo_descriptions: string }
    | undefined;

  if (!model) return NextResponse.json({ error: "Model not found" }, { status: 404 });

  let photos: string[] = [];
  try { photos = JSON.parse(model.photos || "[]"); } catch { /* empty */ }
  if (photos.length === 0) {
    return NextResponse.json({ error: "No photos to describe" }, { status: 400 });
  }

  // Load existing descriptions — skip already described photos
  let existing: Record<string, string> = {};
  try { existing = JSON.parse(model.photo_descriptions || "{}"); } catch { /* empty */ }

  const toDescribe = photos.filter((url) => !existing[url]);
  if (toDescribe.length === 0) {
    return NextResponse.json({ descriptions: existing, skipped: photos.length, described: 0 });
  }

  try {
    const results: Record<string, string> = { ...existing };
    let described = 0;

    // Process each undescribed photo individually (cheaper: Sonnet, 1 photo at a time)
    for (const photoUrl of toDescribe.slice(0, 20)) {
      try {
        const imgRes = await fetch(photoUrl);
        if (!imgRes.ok) continue;
        const buf = Buffer.from(await imgRes.arrayBuffer());
        const b64 = buf.toString("base64");
        const ct = imgRes.headers.get("content-type") || "image/jpeg";

        const response = await fetch("https://api.anthropic.com/v1/messages", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-api-key": apiKey,
            "anthropic-version": "2023-06-01",
          },
          body: JSON.stringify({
            model: "claude-sonnet-4-6",
            max_tokens: 300,
            messages: [{
              role: "user",
              content: [
                {
                  type: "image",
                  source: { type: "base64", media_type: ct, data: b64 },
                },
                {
                  type: "text",
                  text: `Describe this photo of AI model "${model.name}" in 1-2 concise sentences. Focus on: pose, setting/location, lighting, outfit, mood/expression, notable props or accessories. Write in English. Be specific and visual — this description will be used by an AI agent to reference this exact photo when suggesting video concepts or start frames. Do NOT describe the person's physical features (those are stored separately). Only describe the SCENE, POSE, OUTFIT, and SETTING.`,
                },
              ],
            }],
          }),
        });

        if (!response.ok) continue;

        const data = await response.json();
        const desc = data.content?.[0]?.text?.trim();
        if (desc) {
          results[photoUrl] = desc;
          described++;
        }
      } catch {
        // skip failed photo, continue with others
      }
    }

    // Save all descriptions to DB
    db.prepare("UPDATE models SET photo_descriptions = ?, updated_at = unixepoch() WHERE id = ?")
      .run(JSON.stringify(results), id);

    return NextResponse.json({
      descriptions: results,
      described,
      skipped: photos.length - toDescribe.length,
      total: photos.length,
    });
  } catch (err) {
    console.error("Describe photos error:", err);
    return NextResponse.json({ error: "Failed to describe photos" }, { status: 500 });
  }
}
