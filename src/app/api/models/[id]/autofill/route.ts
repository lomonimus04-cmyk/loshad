import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

type RouteParams = { params: Promise<{ id: string }> };

// POST /api/models/:id/autofill — analyze all model photos via Claude Vision
export async function POST(_request: Request, { params }: RouteParams) {
  const { id } = await params;
  const db = getDb();
  const apiKey = process.env.CLAUDE_API_KEY;

  const model = db.prepare("SELECT id, name, photos FROM models WHERE id = ?").get(id) as
    | { id: string; name: string; photos: string }
    | undefined;
  if (!model) return NextResponse.json({ error: "Model not found" }, { status: 404 });

  let photos: string[] = [];
  try { photos = JSON.parse(model.photos || "[]"); } catch { /* empty */ }
  if (photos.length === 0) {
    return NextResponse.json({ error: "No photos to analyze" }, { status: 400 });
  }

  if (!apiKey) {
    return NextResponse.json({ error: "CLAUDE_API_KEY not configured" }, { status: 500 });
  }

  try {
    // Fetch photos and convert to base64 (Claude Vision requires HTTPS, MinIO is HTTP)
    const content: Array<{ type: string; source?: { type: string; media_type: string; data: string }; text?: string }> = [];

    for (const photoUrl of photos.slice(0, 10)) {
      try {
        const imgRes = await fetch(photoUrl);
        if (!imgRes.ok) continue;
        const buf = Buffer.from(await imgRes.arrayBuffer());
        const b64 = buf.toString("base64");
        const ct = imgRes.headers.get("content-type") || "image/jpeg";
        content.push({
          type: "image",
          source: { type: "base64", media_type: ct, data: b64 },
        });
      } catch {
        // skip failed photos
      }
    }

    if (content.length === 0) {
      return NextResponse.json({ error: "Could not fetch any photos" }, { status: 400 });
    }

    content.push({
      type: "text",
      text: `Analyze these ${photos.length} photos of an AI model/persona named "${model.name}". 
      
Based on ALL photos, provide a detailed analysis in the following JSON format (respond ONLY with valid JSON, no markdown):

{
  "appearance": "Detailed physical description for video generation prompts. Include: hair color/style/length, skin tone, eye color, facial features, body type, height impression, overall look. Write in English, optimized for AI video generation prompts. 2-4 sentences.",
  "distinguishing_features": "Unique physical features that make this model recognizable: tattoos, piercings, birthmarks, distinctive smile, dimples, specific body proportions, etc. Comma-separated list.",
  "ethnicity_look": "Apparent ethnic appearance for prompt accuracy (e.g., 'East Asian', 'Mediterranean', 'Scandinavian', 'Mixed/ambiguous'). This is about visual accuracy for AI generation, not identity.",
  "clothing_style": "Predominant fashion style across the photos: types of clothing, colors, accessories, overall aesthetic (e.g., 'streetwear with oversized hoodies', 'elegant minimalist', 'sporty athleisure'). Comma-separated.",
  "photo_quality_notes": "Technical notes about photo quality useful for AI training: lighting conditions, camera angles, background types, consistency of look across photos, best photo for reference.",
  "suggested_primary_angle": "Based on the visual style, setting, clothing, and vibe in the photos — suggest ONE character angle/persona. Examples: 'college student at NYU', 'nurse coming home after a shift', 'pilates instructor in LA', 'corporate girlie in downtown Chicago'. Make it specific and believable.",
  "suggested_angle_backstory": "A short backstory for the suggested angle (2-3 sentences). Include age, occupation details, personality traits, daily habits, location hints. Make it feel like a real person.",
  "suggested_angle_props": "Props/items that would naturally appear with this character based on the photos. Comma-separated list of 4-6 items. Examples: 'iced matcha, textbooks, oversized hoodie, airpods, tote bag'."
}`,
    });

    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-6",
        max_tokens: 2048,
        messages: [{ role: "user", content }],
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      console.error("Claude Vision error:", errText);
      return NextResponse.json({ error: "Claude Vision API error" }, { status: 502 });
    }

    const data = await response.json();
    const rawText = data.content?.[0]?.text || "";

    // Parse JSON from response (handle potential markdown wrapping)
    let parsed: Record<string, string>;
    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      return NextResponse.json({ error: "Failed to parse Claude Vision response" }, { status: 500 });
    }
    parsed = JSON.parse(jsonMatch[0]);

    // Update model in DB
    const fields = ["appearance", "distinguishing_features", "ethnicity_look", "clothing_style", "photo_quality_notes"];
    const updates: string[] = [];
    const values: unknown[] = [];

    for (const field of fields) {
      if (parsed[field]) {
        updates.push(`${field} = ?`);
        values.push(parsed[field]);
      }
    }

    // Auto-fill angle fields only if model doesn't already have a primary_angle
    const currentModel = db.prepare("SELECT primary_angle FROM models WHERE id = ?").get(id) as { primary_angle: string } | undefined;
    if (!currentModel?.primary_angle) {
      if (parsed.suggested_primary_angle) {
        updates.push("primary_angle = ?");
        values.push(parsed.suggested_primary_angle);
      }
      if (parsed.suggested_angle_backstory) {
        updates.push("angle_backstory = ?");
        values.push(parsed.suggested_angle_backstory);
      }
      if (parsed.suggested_angle_props) {
        const propsArr = parsed.suggested_angle_props.split(",").map((s: string) => s.trim()).filter(Boolean);
        updates.push("angle_props = ?");
        values.push(JSON.stringify(propsArr));
      }
    }

    if (updates.length > 0) {
      updates.push("updated_at = unixepoch()");
      values.push(id);
      db.prepare(`UPDATE models SET ${updates.join(", ")} WHERE id = ?`).run(...values);
    }

    // Return updated model
    const updated = db.prepare("SELECT * FROM models WHERE id = ?").get(id);
    return NextResponse.json({ autofill: parsed, model: updated });
  } catch (err) {
    console.error("Autofill error:", err);
    return NextResponse.json({ error: "Failed to analyze photos" }, { status: 500 });
  }
}
