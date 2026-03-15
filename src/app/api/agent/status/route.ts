import { NextResponse } from "next/server";

export async function GET() {
  const kling =
    process.env.KLING_ACCESS_KEY && process.env.KLING_SECRET_KEY
      ? "active"
      : "no_key";
  const sora = process.env.SORA_API_KEY ? "active" : "no_key";
  const seedance = process.env.SEEDANCE_API_KEY ? "active" : "no_key";
  const claude = process.env.CLAUDE_API_KEY ? "active" : "no_key";

  return NextResponse.json({ kling, sora, seedance, claude });
}
