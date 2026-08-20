import type { BankEntry } from "../../../banks/schemas/bank-entry.schema";
import type {
  DnaAddress,
  PromptDNA,
  WeightedBankSelection,
} from "../../prompt-dna/src";
import type { CompatibilitySelection } from "./types";

type LocatedSelection = CompatibilitySelection;

export function collectSelections(dna: PromptDNA): LocatedSelection[] {
  const selections: LocatedSelection[] = [];

  addWeighted(selections, dna.styles, doc("/styles"), "style", false);
  addWeighted(selections, dna.effects, doc("/effects"), "effect", false);
  addWeighted(selections, dna.materials, doc("/materials"), "material", false);
  addScalar(selections, dna.environment?.entryId, doc("/environment"), 65, "environment", true);
  addScalar(selections, dna.camera?.entryId, doc("/camera"), 55, "camera", false);
  addScalar(selections, dna.composition?.entryId, doc("/composition"), 55, "composition", false);
  addScalar(selections, dna.lighting?.entryId, doc("/lighting"), 55, "lighting", false);
  addScalar(selections, dna.palette?.entryId, doc("/palette"), 45, "palette", false);
  addScalar(selections, dna.mood?.entryId, doc("/mood"), 45, "mood", false);

  for (const human of dna.humans) {
    const identity = subject("human", human.id, "/identity");
    addScalar(selections, human.identity.profileId, identity, rolePriority(human.role), "human identity", true);
    addScalar(selections, human.wardrobe.outfitId, subject("human", human.id, "/wardrobe"), 55, "outfit", false);
    for (const garment of human.wardrobe.garments) {
      addScalar(
        selections,
        garment.entryId,
        subject("human", human.id, "/wardrobe/garments"),
        50,
        "garment",
        false,
      );
    }
    addScalar(selections, human.footwear?.entryId, subject("human", human.id, "/footwear"), 55, "footwear", false);
    addScalar(selections, human.pose?.entryId, subject("human", human.id, "/pose"), 45, "human pose", false);
    addWeighted(
      selections,
      human.styleSelections,
      subject("human", human.id, "/styleSelections"),
      "human style",
      false,
    );
  }

  for (const creature of dna.creatures) {
    addScalar(
      selections,
      creature.identity.profileId,
      subject("creature", creature.id, "/identity"),
      rolePriority(creature.role),
      "creature identity",
      true,
    );
    for (const materialId of creature.surface?.materialIds ?? []) {
      addScalar(
        selections,
        materialId,
        subject("creature", creature.id, "/surface/materialIds"),
        50,
        "creature material",
        false,
      );
    }
    addScalar(selections, creature.pose?.entryId, subject("creature", creature.id, "/pose"), 45, "creature pose", false);
    addWeighted(
      selections,
      creature.styleSelections,
      subject("creature", creature.id, "/styleSelections"),
      "creature style",
      false,
    );
  }

  for (const vehicle of dna.vehicles) {
    addScalar(
      selections,
      vehicle.baseVehicle.bankEntryId,
      subject("vehicle", vehicle.id, "/baseVehicle"),
      rolePriority(vehicle.role),
      "base vehicle",
      true,
    );
    addScalar(selections, vehicle.modification.bodyKitId, subject("vehicle", vehicle.id, "/modification/bodyKitId"), 60, "body kit", false);
    for (const aeroId of vehicle.modification.aeroIds) {
      addScalar(selections, aeroId, subject("vehicle", vehicle.id, "/modification/aeroIds"), 50, "aero", false);
    }
    addScalar(selections, vehicle.wheels?.entryId, subject("vehicle", vehicle.id, "/wheels"), 55, "wheels", false);
    addScalar(selections, vehicle.paint?.entryId, subject("vehicle", vehicle.id, "/paint"), 55, "paint", false);
    addScalar(selections, vehicle.wrap?.entryId, subject("vehicle", vehicle.id, "/wrap"), 55, "wrap", false);
    addScalar(selections, vehicle.livery?.entryId, subject("vehicle", vehicle.id, "/livery"), 55, "livery", false);
    for (const decal of vehicle.decals) {
      addScalar(selections, decal.entryId, subject("vehicle", vehicle.id, "/decals"), 45, "decal", false);
    }
    addWeighted(
      selections,
      vehicle.styleSelections,
      subject("vehicle", vehicle.id, "/styleSelections"),
      "vehicle style",
      false,
    );
  }

  return selections;
}

export function bankEntryMap(entries: readonly BankEntry[]): Map<string, BankEntry> {
  return new Map(entries.map((entry) => [entry.id, entry]));
}

function addWeighted(
  output: LocatedSelection[],
  values: readonly WeightedBankSelection[],
  target: DnaAddress,
  label: string,
  centralGoal: boolean,
): void {
  for (const value of values) {
    output.push({
      entryId: value.entryId,
      target,
      priority: value.priority,
      centralGoal,
      label,
    });
  }
}

function addScalar(
  output: LocatedSelection[],
  entryId: string | null | undefined,
  target: DnaAddress,
  priority: number,
  label: string,
  centralGoal: boolean,
): void {
  if (!entryId) return;
  output.push({
    entryId,
    target,
    priority,
    centralGoal,
    label,
  });
}

function doc(path: DnaAddress["path"]): DnaAddress {
  return { scope: "document", path };
}

function subject(
  scope: "human" | "creature" | "vehicle",
  id: string,
  path: DnaAddress["path"],
): DnaAddress {
  return { scope, id, path } as DnaAddress;
}

function rolePriority(role: "primary" | "secondary" | "background"): number {
  return role === "primary" ? 100 : role === "secondary" ? 75 : 50;
}
