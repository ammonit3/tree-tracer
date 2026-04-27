// Shared type definitions for Tree Tracer.

/** A point captured during the outline trace, anchored to device orientation. */
export type OutlinePoint = {
  /** Yaw at the moment of drawing (alpha, 0-360). */
  yaw: number;
  /** Pitch at the moment of drawing (beta, -180 to 180). */
  pitch: number;
};

/** A point during close-up trace (screen-space, normalized 0-1). */
export type CloseUpStroke = {
  color: string;
  points: Array<{ x: number; y: number }>;
};

export type Emotion =
  | "calm"
  | "awe"
  | "gratitude"
  | "curiosity"
  | "longing"
  | "joy"
  | "sadness"
  | "peace";

export type SessionState = {
  outline: OutlinePoint[];
  /** Three-color palette used for the close-up. */
  palette: [string, string, string];
  closeUp: CloseUpStroke[];
  offeringText: string;
  emotion: Emotion | null;
};

export type GenerateRequest = {
  outlineSvgPath: string;
  paletteHex: [string, string, string];
  closeUpSvg: string;
  offeringText: string;
  emotion: Emotion | null;
};

export type GenerateResponse = {
  imageBase64: string;
};
