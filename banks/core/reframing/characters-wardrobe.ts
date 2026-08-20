import { bankId } from "../factories";
import { fixtureBase } from "../fixture-base";
const rules = [
  {
    name: "Separate Human and Creature Bodies",
    trigger: "do not merge subjects",
    positiveInstruction: "Render every human and creature as a separate body and readable silhouette with an independent pose and position.",
    priority: 100,
  },
  {
    name: "Slim Footwear Proportions",
    trigger: "no thick soles",
    positiveInstruction: "Use flat, slim, traditionally proportioned sneaker soles or slim high heels with a thin, refined sole profile.",
    priority: 100,
  },
  {
    name: "Adult Editorial Styling",
    trigger: "adult lingerie",
    positiveInstruction: "Style the clearly adult character in polished, non-explicit editorial fashion with professional campaign direction.",
    priority: 100,
  },
];
export const entries = rules.map(({ name, ...data }) => ({
  ...fixtureBase("reframing", "characters-wardrobe", bankId("reframing", "characters-wardrobe", name), name),
  data,
}));
