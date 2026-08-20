import { bankId } from "../factories";
import { fixtureBase } from "../fixture-base";

const rules = [
  {
    name: "Preserve Exact Vehicle",
    trigger: "do not change the car",
    positiveInstruction: "Preserve the exact vehicle model, generation, body shape, modifications, wheels, stance, paint, wrap, livery, decals, and every placement.",
    priority: 100,
  },
  {
    name: "Coherent Heavy Modification",
    trigger: "heavily modified",
    positiveInstruction: "Use a coherent, purpose-built combination of body kit, wheels, aero, cooling, stance, and functional details.",
    priority: 80,
  },
  {
    name: "Independent Vehicle Graphics",
    trigger: "change wrap only",
    positiveInstruction: "Change only the wrap layer while preserving paint, livery, decals, placement, wheels, body kit, and vehicle identity.",
    priority: 100,
  },
];

export const entries = rules.map(({ name, ...data }) => ({
  ...fixtureBase("reframing", "vehicles", bankId("reframing", "vehicles", name), name),
  data,
}));
