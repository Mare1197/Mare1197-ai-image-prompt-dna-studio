import { bankId } from "../factories";
import { fixtureBase } from "../fixture-base";
const poses = [
  "Standing Creature", "Crouching Creature", "Emerging Creature",
  "Floating Creature", "Flying Creature", "Coiling Creature",
  "Protecting Creature", "Posing Creature", "Reflected Creature",
  "Forming From Particles",
];
export const entries = poses.map((displayName) => ({
  ...fixtureBase("pose", "creature-action", bankId("pose", "creature-action", displayName), displayName),
  data: { subjectKinds: ["creature"], action: displayName, nonExplicit: true },
}));
