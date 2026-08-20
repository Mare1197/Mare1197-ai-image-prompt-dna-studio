import type { DnaAddress } from "../../prompt-dna/src";
import type { ReferenceRole } from "../../shared-types/src";
import type { ReferenceRolePolicy } from "./types";

const DOCUMENT_CREATIVE_PATHS = [
  "/goal",
  "/environment",
  "/camera",
  "/composition",
  "/lighting",
  "/palette",
  "/mood",
  "/styles",
  "/effects",
  "/materials",
] as const;

const HUMAN_CREATIVE_PATHS = [
  "/identity",
  "/appearance",
  "/wardrobe",
  "/footwear",
  "/pose",
  "/styleSelections",
] as const;

const CREATURE_CREATIVE_PATHS = [
  "/identity",
  "/anatomy",
  "/scale",
  "/surface",
  "/pose",
  "/styleSelections",
] as const;

const VEHICLE_CREATIVE_PATHS = [
  "/baseVehicle",
  "/modification",
  "/wheels",
  "/paint",
  "/wrap",
  "/livery",
  "/decals",
  "/styleSelections",
] as const;

const broadCreativeRules = [
  { scope: "document", pathPrefixes: DOCUMENT_CREATIVE_PATHS },
  { scope: "human", pathPrefixes: HUMAN_CREATIVE_PATHS },
  { scope: "creature", pathPrefixes: CREATURE_CREATIVE_PATHS },
  { scope: "vehicle", pathPrefixes: VEHICLE_CREATIVE_PATHS },
] as const;

export const REFERENCE_ROLE_POLICIES = {
  style: {
    label: "Style",
    targetRules: [
      { scope: "document", pathPrefixes: ["/styles"] },
      { scope: "human", pathPrefixes: ["/styleSelections"] },
      { scope: "creature", pathPrefixes: ["/styleSelections"] },
      { scope: "vehicle", pathPrefixes: ["/styleSelections"] },
    ],
  },
  characterIdentity: {
    label: "Character identity",
    targetRules: [
      { scope: "human", pathPrefixes: ["/identity", "/appearance"] },
    ],
  },
  productIdentity: {
    label: "Product identity",
    targetRules: [{ scope: "vehicle", pathPrefixes: ["/baseVehicle"] }],
  },
  pose: {
    label: "Pose",
    targetRules: [
      { scope: "human", pathPrefixes: ["/pose"] },
      { scope: "creature", pathPrefixes: ["/pose"] },
    ],
  },
  composition: {
    label: "Whole composition",
    targetRules: [{ scope: "document", pathPrefixes: ["/composition"] }],
  },
  cameraAngle: {
    label: "Camera",
    targetRules: [{ scope: "document", pathPrefixes: ["/camera"] }],
  },
  lighting: {
    label: "Lighting",
    targetRules: [{ scope: "document", pathPrefixes: ["/lighting"] }],
  },
  colorPalette: {
    label: "Color palette",
    targetRules: [{ scope: "document", pathPrefixes: ["/palette"] }],
  },
  background: {
    label: "Background",
    targetRules: [{ scope: "document", pathPrefixes: ["/environment"] }],
  },
  texture: {
    label: "Texture",
    targetRules: [
      { scope: "document", pathPrefixes: ["/materials"] },
      { scope: "creature", pathPrefixes: ["/surface"] },
    ],
  },
  material: {
    label: "Material",
    targetRules: [
      { scope: "document", pathPrefixes: ["/materials"] },
      { scope: "creature", pathPrefixes: ["/surface"] },
    ],
  },
  selectedDetail: {
    label: "Selected detail",
    targetRules: broadCreativeRules,
  },
  generalInspiration: {
    label: "General inspiration",
    targetRules: broadCreativeRules,
  },
  face: {
    label: "Face",
    targetRules: [
      { scope: "human", pathPrefixes: ["/identity", "/appearance"] },
    ],
  },
  body: {
    label: "Body",
    targetRules: [{ scope: "human", pathPrefixes: ["/appearance"] }],
  },
  wardrobe: {
    label: "Wardrobe",
    targetRules: [{ scope: "human", pathPrefixes: ["/wardrobe"] }],
  },
  lingerie: {
    label: "Lingerie",
    targetRules: [{ scope: "human", pathPrefixes: ["/wardrobe"] }],
  },
  footwear: {
    label: "Footwear",
    targetRules: [{ scope: "human", pathPrefixes: ["/footwear"] }],
  },
  monsterDesign: {
    label: "Monster design",
    targetRules: [
      {
        scope: "creature",
        pathPrefixes: ["/identity", "/anatomy", "/scale", "/pose"],
      },
    ],
  },
  monsterSurface: {
    label: "Monster surface",
    targetRules: [{ scope: "creature", pathPrefixes: ["/surface"] }],
  },
  vehicleModel: {
    label: "Vehicle model",
    targetRules: [{ scope: "vehicle", pathPrefixes: ["/baseVehicle"] }],
  },
  vehicleShape: {
    label: "Vehicle shape",
    targetRules: [
      {
        scope: "vehicle",
        pathPrefixes: ["/baseVehicle", "/modification"],
      },
    ],
  },
  bodyKit: {
    label: "Body kit",
    targetRules: [{ scope: "vehicle", pathPrefixes: ["/modification"] }],
  },
  wheels: {
    label: "Wheels",
    targetRules: [{ scope: "vehicle", pathPrefixes: ["/wheels"] }],
  },
  paint: {
    label: "Paint",
    targetRules: [{ scope: "vehicle", pathPrefixes: ["/paint"] }],
  },
  wrap: {
    label: "Wrap",
    targetRules: [{ scope: "vehicle", pathPrefixes: ["/wrap"] }],
  },
  livery: {
    label: "Livery",
    targetRules: [{ scope: "vehicle", pathPrefixes: ["/livery"] }],
  },
  decals: {
    label: "Decals",
    targetRules: [{ scope: "vehicle", pathPrefixes: ["/decals"] }],
  },
  palette: {
    label: "Palette",
    targetRules: [{ scope: "document", pathPrefixes: ["/palette"] }],
  },
  environment: {
    label: "Environment",
    targetRules: [{ scope: "document", pathPrefixes: ["/environment"] }],
  },
  mood: {
    label: "Mood",
    targetRules: [{ scope: "document", pathPrefixes: ["/mood"] }],
  },
} as const satisfies Record<ReferenceRole, ReferenceRolePolicy>;

export function referenceRoleAllowsTarget(
  role: ReferenceRole,
  target: DnaAddress,
): boolean {
  return REFERENCE_ROLE_POLICIES[role].targetRules.some(
    (rule) =>
      rule.scope === target.scope &&
      rule.pathPrefixes.some((path) => pathContains(path, target.path)),
  );
}

function pathContains(container: string, candidate: string): boolean {
  return (
    candidate === container ||
    candidate.startsWith(container.endsWith("/") ? container : `${container}/`)
  );
}
