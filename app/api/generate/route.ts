// Serverless route that calls OpenAI gpt-image-1 with a prompt assembled from
// session state. The API key never leaves the server.

import { NextResponse } from "next/server";
import { buildPrompt } from "@/lib/prompt";
import type { GenerateRequest, GenerateResponse } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "OPENAI_API_KEY not configured on server" },
      { status: 500 }
    );
  }

  let body: GenerateRequest;
  try {
    body = (await request.json()) as GenerateRequest;
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }

  const prompt = buildPrompt({
    paletteHex: body.paletteHex,
    offeringText: body.offeringText,
    emotion: body.emotion,
  });

  try {
    const res = await fetch("https://api.openai.com/v1/images/generations", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: "gpt-image-1",
        prompt,
        size: "1024x1536",
        quality: "low",
        n: 1,
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      console.error("OpenAI error:", res.status, errText);
      return NextResponse.json(
        { error: `OpenAI ${res.status}: ${errText.slice(0, 500)}` },
        { status: 502 }
      );
    }

    const data = (await res.json()) as {
      data?: Array<{ b64_json?: string }>;
    };
    const b64 = data.data?.[0]?.b64_json;
    if (!b64) {
      return NextResponse.json(
        { error: "no image in response" },
        { status: 502 }
      );
    }

    const payload: GenerateResponse = { imageBase64: b64 };
    return NextResponse.json(payload);
  } catch (e) {
    console.error("generate error:", e);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "unknown error" },
      { status: 500 }
    );
  }
}
