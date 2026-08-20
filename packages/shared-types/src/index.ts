export type Brand<Value, Name extends string> = Value & {
  readonly __brand: Name;
};

export type IsoDateTime = Brand<string, "IsoDateTime"> | string;

export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };

export type ProjectId = Brand<string, "ProjectId">;
export type PromptId = Brand<string, "PromptId">;
export type PromptVersionId = Brand<string, "PromptVersionId">;
export type PromptDNAId = Brand<string, "PromptDNAId">;
export type HumanId = Brand<string, "HumanId">;
export type CreatureId = Brand<string, "CreatureId">;
export type VehicleId = Brand<string, "VehicleId">;
export type BankEntryId = Brand<string, "BankEntryId">;
export type ReferenceId = Brand<string, "ReferenceId">;

export type NamedPresetSize =
  | "square"
  | "portrait"
  | "story"
  | "landscape";

export const NAMED_PRESET_SIZES = [
  "square",
  "portrait",
  "story",
  "landscape",
] as const satisfies readonly NamedPresetSize[];

export type ReferenceRole =
  | "style"
  | "characterIdentity"
  | "productIdentity"
  | "pose"
  | "composition"
  | "cameraAngle"
  | "lighting"
  | "colorPalette"
  | "background"
  | "texture"
  | "material"
  | "selectedDetail"
  | "generalInspiration"
  | "face"
  | "body"
  | "wardrobe"
  | "lingerie"
  | "footwear"
  | "monsterDesign"
  | "monsterSurface"
  | "vehicleModel"
  | "vehicleShape"
  | "bodyKit"
  | "wheels"
  | "paint"
  | "wrap"
  | "livery"
  | "decals"
  | "palette"
  | "environment"
  | "mood";

export const REFERENCE_ROLES = [
  "style",
  "characterIdentity",
  "productIdentity",
  "pose",
  "composition",
  "cameraAngle",
  "lighting",
  "colorPalette",
  "background",
  "texture",
  "material",
  "selectedDetail",
  "generalInspiration",
  "face",
  "body",
  "wardrobe",
  "lingerie",
  "footwear",
  "monsterDesign",
  "monsterSurface",
  "vehicleModel",
  "vehicleShape",
  "bodyKit",
  "wheels",
  "paint",
  "wrap",
  "livery",
  "decals",
  "palette",
  "environment",
  "mood",
] as const satisfies readonly ReferenceRole[];

export interface ValidationIssue<Path = string> {
  code: string;
  severity: "info" | "warning" | "error";
  path: Path | null;
  message: string;
  source: "schema" | "compatibility" | "policy" | "import";
  repairable: boolean;
}
