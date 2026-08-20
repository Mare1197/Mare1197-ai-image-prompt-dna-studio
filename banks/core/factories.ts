import type { BankType } from "../schemas";
import { fixtureBase } from "./fixture-base";

export function bankId(
  bank: BankType,
  category: string,
  displayName: string,
): string {
  return `${bank}-${slug(category)}-${slug(displayName)}`;
}

export function styleEntries(category: string, names: string[]) {
  return names.map((displayName) => ({
    ...fixtureBase(
      "style",
      category,
      bankId("style", category, displayName),
      displayName,
    ),
    data: {
      family: category,
      hierarchy: "primary",
    },
  }));
}

export function effectEntries(category: string, names: string[]) {
  return names.map((displayName) => ({
    ...fixtureBase(
      "effect",
      category,
      bankId("effect", category, displayName),
      displayName,
    ),
    data: {
      effectCategory: category,
      intensity: "subtle",
    },
  }));
}

export function locationEntries(category: string, names: string[]) {
  return names.map((displayName) => ({
    ...fixtureBase(
      "location",
      category,
      bankId("location", category, displayName),
      displayName,
    ),
    data: {
      environmentType: category,
      spatialFeatures: [displayName],
      weatherCompatible: ["clear", "rain", "mist"],
    },
  }));
}

export function cameraEntries(
  category: string,
  values: Array<{
    name: string;
    height: string;
    angle: string;
    framing: string;
    lensCharacter?: string;
  }>,
) {
  return values.map(({ name, ...data }) => ({
    ...fixtureBase(
      "camera",
      category,
      bankId("camera", category, name),
      name,
    ),
    data,
  }));
}

export function lightingEntries(category: string, names: string[]) {
  return names.map((displayName) => ({
    ...fixtureBase(
      "lighting",
      category,
      bankId("lighting", category, displayName),
      displayName,
    ),
    data: {
      system: category,
      direction: displayName,
      softness: "controlled",
      contrast: "balanced",
      colors: ["neutral"],
    },
  }));
}

export function paletteEntries(category: string, names: string[]) {
  return names.map((displayName) => ({
    ...fixtureBase(
      "palette",
      category,
      bankId("palette", category, displayName),
      displayName,
    ),
    data: {
      primary: displayName,
      secondary: "neutral",
      accents: ["controlled accent"],
      saturation: "balanced",
      temperature: "balanced",
    },
  }));
}

export function moodEntries(names: string[]) {
  return names.map((displayName) => ({
    ...fixtureBase(
      "mood",
      "atmosphere",
      bankId("mood", "atmosphere", displayName),
      displayName,
    ),
    data: {
      descriptors: [displayName],
      intensity: 0.7,
    },
  }));
}

export function materialEntries(category: string, names: string[]) {
  return names.map((displayName) => ({
    ...fixtureBase(
      "material",
      category,
      bankId("material", category, displayName),
      displayName,
    ),
    data: {
      domain: category,
      surface: displayName,
      response: "physically readable surface response",
    },
  }));
}

export function garmentEntries(
  category: string,
  names: string[],
  layer: "base" | "top" | "bottom" | "outerwear" | "accessory",
) {
  return names.map((displayName) => ({
    ...fixtureBase(
      "wardrobe",
      category,
      bankId("wardrobe", category, displayName),
      displayName,
    ),
    data: {
      kind: "garment",
      garmentType: displayName,
      adultOnly: false,
      editorialOnly: false,
      layer,
    },
  }));
}

export function lingerieEntries(names: string[]) {
  return names.map((displayName) => ({
    ...fixtureBase(
      "wardrobe",
      "lingerie-editorial",
      bankId("wardrobe", "lingerie-editorial", displayName),
      displayName,
    ),
    data: {
      kind: "lingerie",
      garmentType: displayName,
      adultOnly: true,
      editorialOnly: true,
      layer: "base",
    },
  }));
}

export function creatureEntries(category: string, names: string[]) {
  return names.map((displayName) => ({
    ...fixtureBase(
      "creature",
      category,
      bankId("creature", category, displayName),
      displayName,
    ),
    data: {
      creatureType: displayName,
      bodyPlan: `${category} distinct creature anatomy`,
      scale:
        category === "giants"
          ? "giant"
          : category === "companions"
            ? "tiny"
            : "human-scale",
      surfaceTags: [displayName],
      graphicGore: false,
    },
  }));
}

export interface VehicleSpec {
  name: string;
  manufacturer: string;
  model: string;
  generation?: string | null;
  yearRange?: string | null;
  bodyStyle: string;
  aliases?: string[];
  generic?: boolean;
}

export function vehicleEntries(category: string, specs: VehicleSpec[]) {
  return specs.map((spec) => ({
    ...fixtureBase(
      "vehicle",
      category,
      bankId("vehicle", category, spec.name),
      spec.name,
    ),
    aliases: spec.aliases ?? [],
    data: {
      kind: "base-vehicle",
      manufacturer: spec.manufacturer,
      model: spec.model,
      generation: spec.generation ?? null,
      yearRange: spec.yearRange ?? null,
      bodyStyle: spec.bodyStyle,
      generic: spec.generic ?? false,
    },
  }));
}

export function wrapEntries(category: string, names: string[]) {
  return names.map((displayName) => ({
    ...fixtureBase(
      "wrap",
      category,
      bankId("wrap", category, displayName),
      displayName,
    ),
    data: {
      finish: displayName,
      coverage: "full",
      pattern: category === "finishes" ? null : displayName,
    },
  }));
}

export function liveryEntries(category: string, names: string[]) {
  return names.map((displayName) => ({
    ...fixtureBase(
      "livery",
      category,
      bankId("livery", category, displayName),
      displayName,
    ),
    data: {
      pattern: displayName,
      placements: ["hood", "doors", "quarter panels"],
      fictionalSponsorsOnly: true,
    },
  }));
}

export function decalEntries(category: string, names: string[]) {
  return names.map((displayName) => ({
    ...fixtureBase(
      "decal",
      category,
      bankId("decal", category, displayName),
      displayName,
    ),
    data: {
      decalType: displayName,
      placements: ["doors"],
      textPolicy: displayName.toLocaleLowerCase("en").includes("text")
        ? "untrusted-user-text"
        : "fictional-only",
    },
  }));
}

function slug(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("en")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}
