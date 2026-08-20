import type {
  CreatureSubjectDNA,
  HumanSubjectDNA,
  VehicleDNA,
} from "../../prompt-dna/src";
import {
  describeLocks,
  entryPhrase,
  joinNatural,
  sentence,
  weightedPhrases,
} from "./language";
import type {
  ComposedPromptSection,
  PromptSectionContext,
} from "./types";

export function composeSections(
  context: PromptSectionContext,
): ComposedPromptSection[] {
  const sections: Array<ComposedPromptSection | null> = [
    goalSection(context),
    humanSection(context),
    creatureSection(context),
    vehicleSection(context),
    environmentSection(context),
    cameraSection(context),
    lightingSection(context),
    visualSection(context),
    constraintSection(context),
    {
      id: "finish",
      title: "Finish",
      text: sentence(
        "Create a cohesive, highly resolved image with intentional detail, believable material response, and a clear visual hierarchy",
      ),
    },
  ];
  return sections.filter(
    (section): section is ComposedPromptSection =>
      Boolean(section?.text.trim()),
  );
}

function goalSection(
  { dna }: PromptSectionContext,
): ComposedPromptSection | null {
  const direction = joinNatural(
    [dna.goal.title, dna.goal.intent, dna.goal.usage && `created for ${dna.goal.usage}`].filter(
      (value): value is string => Boolean(value?.trim()),
    ),
  );
  return direction
    ? { id: "goal", title: "Goal", text: sentence(direction) }
    : null;
}

function humanSection(
  context: PromptSectionContext,
): ComposedPromptSection | null {
  if (context.dna.humans.length === 0) return null;
  const subjects = ordered(context.dna.humans).map((human, index) =>
    describeHuman(human, context, index),
  );
  return {
    id: "humans",
    title: "Human subjects",
    text: sentence(`Human subjects: ${joinNatural(subjects)}`),
  };
}

function describeHuman(
  human: HumanSubjectDNA,
  context: PromptSectionContext,
  index: number,
): string {
  const identity = joinNatural(
    [
      human.identity.name ?? "",
      entryPhrase(context.entries, human.identity.profileId),
      human.identity.description ?? "",
    ].filter(Boolean),
  );
  const appearance = joinNatural(
    [
      human.adultStatus === "adult-confirmed" ? "clearly adult" : "",
      human.appearance.agePresentation ?? "",
      human.appearance.hair ? `${human.appearance.hair} hair` : "",
      ...human.appearance.features,
    ].filter(Boolean),
  );
  const garments = [
    entryPhrase(context.entries, human.wardrobe.outfitId),
    ...human.wardrobe.garments.map((garment) =>
      entryPhrase(context.entries, garment.entryId),
    ),
    ...human.wardrobe.stylingNotes,
  ].filter(Boolean);
  const footwear = human.footwear
    ? joinNatural(
        [
          entryPhrase(context.entries, human.footwear.entryId),
          human.footwear.color ?? "",
          human.footwear.silhouette.replace(/-/g, " "),
          `${human.footwear.soleProfile.replace(/-/g, " ")} sole`,
        ].filter(Boolean),
      )
    : "";
  const pose = human.pose
    ? joinNatural(
        [
          entryPhrase(context.entries, human.pose.entryId),
          human.pose.description ?? "",
          human.pose.action ?? "",
        ].filter(Boolean),
      )
    : "";
  const styles = weightedPhrases(context.entries, human.styleSelections).map(
    (style) => style.phrase,
  );
  return joinNatural(
    [
      `${ordinalRole(human.role, index)} human${identity ? `, ${identity}` : ""}`,
      appearance,
      garments.length ? `wearing ${joinNatural(garments)}` : "",
      footwear ? `with ${footwear}` : "",
      pose ? `posed ${pose}` : "",
      styles.length ? `with ${joinNatural(styles)} subject styling` : "",
    ].filter(Boolean),
  );
}

function creatureSection(
  context: PromptSectionContext,
): ComposedPromptSection | null {
  if (context.dna.creatures.length === 0) return null;
  const subjects = ordered(context.dna.creatures).map((creature, index) =>
    describeCreature(creature, context, index),
  );
  return {
    id: "creatures",
    title: "Creature subjects",
    text: sentence(`Creature subjects: ${joinNatural(subjects)}`),
  };
}

function describeCreature(
  creature: CreatureSubjectDNA,
  context: PromptSectionContext,
  index: number,
): string {
  const identity = joinNatural(
    [
      creature.identity.name ?? "",
      entryPhrase(context.entries, creature.identity.profileId),
      creature.identity.creatureType,
      creature.identity.description ?? "",
    ].filter(Boolean),
  );
  const anatomy = joinNatural(
    [creature.anatomy.bodyPlan ?? "", ...creature.anatomy.traits].filter(Boolean),
  );
  const scale = creature.scale
    ? `${creature.scale.label.replace(/-/g, " ")} scale${
        creature.scale.relativeTo ? ` relative to ${creature.scale.relativeTo}` : ""
      }`
    : "";
  const surface = creature.surface
    ? joinNatural(
        [
          ...creature.surface.materialIds.map((materialId) =>
            entryPhrase(context.entries, materialId),
          ),
          creature.surface.description ?? "",
        ].filter(Boolean),
      )
    : "";
  const pose = creature.pose
    ? joinNatural(
        [
          entryPhrase(context.entries, creature.pose.entryId),
          creature.pose.description ?? "",
          creature.pose.action ?? "",
        ].filter(Boolean),
      )
    : "";
  return joinNatural(
    [
      `${ordinalRole(creature.role, index)} creature, ${identity}`,
      anatomy ? `with ${anatomy} anatomy` : "",
      scale,
      surface ? `featuring ${surface} surfaces` : "",
      pose ? `posed ${pose}` : "",
    ].filter(Boolean),
  );
}

function vehicleSection(
  context: PromptSectionContext,
): ComposedPromptSection | null {
  if (context.dna.vehicles.length === 0) return null;
  const vehicles = ordered(context.dna.vehicles).map((vehicle, index) =>
    describeVehicle(vehicle, context, index),
  );
  return {
    id: "vehicles",
    title: "Vehicles",
    text: sentence(`Vehicles: ${joinNatural(vehicles)}`),
  };
}

function describeVehicle(
  vehicle: VehicleDNA,
  context: PromptSectionContext,
  index: number,
): string {
  const base = joinNatural(
    [
      vehicle.baseVehicle.manufacturer,
      vehicle.baseVehicle.model,
      vehicle.baseVehicle.generation ?? "",
      vehicle.baseVehicle.yearRange ?? "",
      entryPhrase(context.entries, vehicle.baseVehicle.bankEntryId),
    ].filter(Boolean),
  );
  const modifications = joinNatural(
    [
      vehicle.modification.level.replace(/-/g, " "),
      entryPhrase(context.entries, vehicle.modification.bodyKitId),
      ...vehicle.modification.aeroIds.map((id) =>
        entryPhrase(context.entries, id),
      ),
      vehicle.modification.stance ?? "",
      ...vehicle.modification.notes,
    ].filter(Boolean),
  );
  const layers = [
    vehicle.wheels
      ? `wheels: ${joinNatural(
          [
            entryPhrase(context.entries, vehicle.wheels.entryId),
            vehicle.wheels.description ?? "",
            vehicle.wheels.color ?? "",
          ].filter(Boolean),
        )}`
      : "",
    vehicle.paint
      ? `paint: ${joinNatural(
          [
            entryPhrase(context.entries, vehicle.paint.entryId),
            vehicle.paint.color ?? "",
            vehicle.paint.finish ?? "",
          ].filter(Boolean),
        )}`
      : "",
    vehicle.wrap
      ? `wrap: ${joinNatural(
          [
            entryPhrase(context.entries, vehicle.wrap.entryId),
            vehicle.wrap.description ?? "",
            `${vehicle.wrap.coverage} coverage`,
          ].filter(Boolean),
        )}`
      : "",
    vehicle.livery
      ? `livery: ${joinNatural(
          [
            entryPhrase(context.entries, vehicle.livery.entryId),
            vehicle.livery.description ?? "",
            vehicle.livery.placement.length
              ? `placed on ${joinNatural(vehicle.livery.placement)}`
              : "",
          ].filter(Boolean),
        )}`
      : "",
    ...vehicle.decals.map(
      (decal) =>
        `decal: ${joinNatural(
          [
            entryPhrase(context.entries, decal.entryId),
            decal.description ?? "",
            `placed on ${decal.placement}`,
          ].filter(Boolean),
        )}`,
    ),
  ].filter(Boolean);
  return joinNatural(
    [
      `${ordinalRole(vehicle.role, index)} vehicle, ${base}`,
      modifications ? `modification: ${modifications}` : "",
      ...layers,
    ].filter(Boolean),
  );
}

function environmentSection(
  context: PromptSectionContext,
): ComposedPromptSection | null {
  const { dna, entries } = context;
  const environment = dna.environment
    ? joinNatural(
        [
          entryPhrase(entries, dna.environment.entryId),
          dna.environment.description ?? "",
          ...dna.environment.details,
        ].filter(Boolean),
      )
    : "";
  return environment
    ? {
        id: "environment",
        title: "Environment",
        text: sentence(`Set the scene in ${environment}`),
      }
    : null;
}

function cameraSection(
  context: PromptSectionContext,
): ComposedPromptSection | null {
  const { dna, entries } = context;
  const camera = dna.camera
    ? joinNatural(
        [
          entryPhrase(entries, dna.camera.entryId),
          dna.camera.description ?? "",
          dna.camera.lens ?? "",
          dna.camera.angle ?? "",
          ...dna.camera.details,
        ].filter(Boolean),
      )
    : "";
  const composition = dna.composition
    ? joinNatural(
        [
          entryPhrase(entries, dna.composition.entryId),
          dna.composition.description ?? "",
          dna.composition.framing ?? "",
          ...dna.composition.details,
        ].filter(Boolean),
      )
    : "";
  const text = joinNatural(
    [
      camera ? `camera: ${camera}` : "",
      composition ? `composition: ${composition}` : "",
    ].filter(Boolean),
  );
  return text
    ? {
        id: "camera-composition",
        title: "Camera and composition",
        text: sentence(`Use ${text}`),
      }
    : null;
}

function lightingSection(
  context: PromptSectionContext,
): ComposedPromptSection | null {
  const { dna, entries } = context;
  const lighting = dna.lighting
    ? joinNatural(
        [
          entryPhrase(entries, dna.lighting.entryId),
          dna.lighting.description ?? "",
          dna.lighting.direction ?? "",
          dna.lighting.contrast ?? "",
          ...dna.lighting.details,
        ].filter(Boolean),
      )
    : "";
  const palette = dna.palette
    ? joinNatural(
        [
          entryPhrase(entries, dna.palette.entryId),
          dna.palette.description ?? "",
          ...dna.palette.colors,
          ...dna.palette.details,
        ].filter(Boolean),
      )
    : "";
  const mood = dna.mood
    ? joinNatural(
        [
          entryPhrase(entries, dna.mood.entryId),
          dna.mood.description ?? "",
          ...dna.mood.details,
        ].filter(Boolean),
      )
    : "";
  const text = joinNatural(
    [
      lighting ? `lighting: ${lighting}` : "",
      palette ? `color palette: ${palette}` : "",
      mood ? `mood: ${mood}` : "",
    ].filter(Boolean),
  );
  return text
    ? {
        id: "lighting-color-mood",
        title: "Lighting, color, and mood",
        text: sentence(`Shape the image with ${text}`),
      }
    : null;
}

function visualSection(
  context: PromptSectionContext,
): ComposedPromptSection | null {
  const styles = weightedPhrases(context.entries, context.dna.styles);
  const styleText = joinNatural(
    styles.slice(0, 3).map((style, index) =>
      index === 0
        ? `primary style: ${style.phrase}`
        : index === 1
          ? `supporting style: ${style.phrase}`
          : `accent influence: ${style.phrase}`,
    ),
  );
  const effects = weightedPhrases(context.entries, context.dna.effects).map(
    (effect) => `${strengthWord(effect.strength)} ${effect.phrase}`,
  );
  const materials = weightedPhrases(context.entries, context.dna.materials).map(
    (material) => material.phrase,
  );
  const text = joinNatural(
    [
      styleText,
      effects.length ? `effects: ${joinNatural(effects)}` : "",
      materials.length ? `materials: ${joinNatural(materials)}` : "",
    ].filter(Boolean),
  );
  return text
    ? {
        id: "visual-direction",
        title: "Visual direction",
        text: sentence(`Establish ${text}`),
      }
    : null;
}

function constraintSection(
  context: PromptSectionContext,
): ComposedPromptSection | null {
  const locks = describeLocks(context.dna, context.entries);
  const accepted = context.dna.positiveReframing
    .filter((record) => record.status === "accepted")
    .sort((left, right) => left.id.localeCompare(right.id))
    .map((record) => record.positiveInstruction);
  const text = joinNatural([locks.text, ...accepted].filter(Boolean));
  return text
    ? {
        id: "critical-constraints",
        title: "Critical constraints",
        text: sentence(`Honor these positive constraints: ${text}`),
      }
    : null;
}

function ordered<T extends { role: "primary" | "secondary" | "background"; id: string }>(
  values: readonly T[],
): T[] {
  const rank = { primary: 0, secondary: 1, background: 2 };
  return [...values].sort(
    (left, right) =>
      rank[left.role] - rank[right.role] || left.id.localeCompare(right.id),
  );
}

function ordinalRole(
  role: "primary" | "secondary" | "background",
  index: number,
): string {
  return `${role}${index > 0 ? ` ${index + 1}` : ""}`;
}

function strengthWord(strength: number): string {
  return strength >= 0.75 ? "strong" : strength >= 0.4 ? "moderate" : "subtle";
}

