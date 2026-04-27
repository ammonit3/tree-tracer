// Builds the image-generation prompt from session state.

import type { Emotion } from "./types";

const EMOTION_DESCRIPTORS: Record<Emotion, string> = {
  calm: "stillness, soft horizontal light, slow breath",
  awe: "verticality, towering presence, hush",
  gratitude: "warm offering, hand-on-bark intimacy, golden",
  curiosity: "looking closer, intricate textures, finely observed",
  longing: "distance and reaching, dusk colors, melancholy blue",
  joy: "dappled light, scattered leaves, springtime greens",
  sadness: "rain-wet bark, muted tones, quiet",
  peace: "deep evening blue, settled, rooted",
};

export function buildPrompt(args: {
  paletteHex: [string, string, string];
  offeringText: string;
  emotion: Emotion | null;
}): string {
  const { paletteHex, offeringText, emotion } = args;

  const emotionLine = emotion
    ? `Mood: ${emotion} — ${EMOTION_DESCRIPTORS[emotion]}.`
    : "Mood: quiet observation.";

  const paletteLine = `Palette drawn from the bark: ${paletteHex.join(", ")}.`;

  const offeringLine = offeringText.trim()
    ? `An offering left at its base, in the player's words: "${offeringText.trim().slice(0, 280)}".`
    : "";

  return [
    "A tender, hand-traced portrait of a single tree, depicted as if drawn",
    "in delicate ink lines and washes by a careful observer.",
    "Soft brush strokes, generous negative space, painterly but restrained.",
    "Composition: full tree from root to crown, vertical orientation,",
    "centered, with breathing room around it.",
    paletteLine,
    emotionLine,
    offeringLine,
    "Style: contemporary illustrated naturalism — like a botanical journal",
    "rendered with the warmth of a personal sketchbook. No text or labels.",
  ]
    .filter(Boolean)
    .join(" ");
}
