import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { uploadFile, deleteFile } from "@/lib/s3";
import { v4 as uuid } from "uuid";

type RouteParams = { params: Promise<{ id: string }> };

// POST /api/models/:id/photos — upload photo to MinIO
export async function POST(request: Request, { params }: RouteParams) {
  const { id } = await params;
  const db = getDb();

  const model = db.prepare("SELECT id, photos FROM models WHERE id = ?").get(id) as
    | { id: string; photos: string }
    | undefined;
  if (!model) return NextResponse.json({ error: "Model not found" }, { status: 404 });

  const formData = await request.formData();
  const file = formData.get("file") as File | null;
  if (!file) return NextResponse.json({ error: "No file provided" }, { status: 400 });

  const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
  const allowed = ["jpg", "jpeg", "png", "webp", "gif"];
  if (!allowed.includes(ext)) {
    return NextResponse.json({ error: "Unsupported file type" }, { status: 400 });
  }

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  const filename = `${uuid()}.${ext}`;
  const key = `model-photos/${id}/${filename}`;

  try {
    const url = await uploadFile(key, buffer, file.type || "image/jpeg");

    // Append to model's photos array
    let photos: string[] = [];
    try { photos = JSON.parse(model.photos || "[]"); } catch { /* keep empty */ }
    photos.push(url);

    db.prepare("UPDATE models SET photos = ?, updated_at = unixepoch() WHERE id = ?")
      .run(JSON.stringify(photos), id);

    return NextResponse.json({ url, photos }, { status: 201 });
  } catch (err) {
    console.error("Photo upload error:", err);
    return NextResponse.json(
      { error: "Failed to upload photo. Check MinIO connection." },
      { status: 500 },
    );
  }
}

// DELETE /api/models/:id/photos — remove a photo
export async function DELETE(request: Request, { params }: RouteParams) {
  const { id } = await params;
  const db = getDb();

  const model = db.prepare("SELECT id, photos FROM models WHERE id = ?").get(id) as
    | { id: string; photos: string }
    | undefined;
  if (!model) return NextResponse.json({ error: "Model not found" }, { status: 404 });

  const body = (await request.json()) as { url?: string };
  if (!body.url) return NextResponse.json({ error: "url is required" }, { status: 400 });

  let photos: string[] = [];
  try { photos = JSON.parse(model.photos || "[]"); } catch { /* keep empty */ }
  
  const idx = photos.indexOf(body.url);
  if (idx === -1) return NextResponse.json({ error: "Photo not found" }, { status: 404 });

  // Extract key from URL for S3 delete
  try {
    const urlObj = new URL(body.url);
    // pathname = /bucket/key — strip leading /bucket/
    const pathParts = urlObj.pathname.split("/").filter(Boolean);
    if (pathParts.length >= 2) {
      const key = pathParts.slice(1).join("/");
      await deleteFile(key);
    }
  } catch {
    // S3 delete failed, still remove from DB
  }

  photos.splice(idx, 1);
  db.prepare("UPDATE models SET photos = ?, updated_at = unixepoch() WHERE id = ?")
    .run(JSON.stringify(photos), id);

  return NextResponse.json({ photos });
}
