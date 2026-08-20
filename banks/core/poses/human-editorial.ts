import { bankId } from "../factories";
import { fixtureBase } from "../fixture-base";
const poses = [
  "Editorial Standing", "Editorial Walking", "Leaning", "Seated",
  "Crouching", "Group Lineup", "Holding Jacket", "Holding Helmet",
  "Holding Car Keys", "Non-Explicit Lingerie Standing",
  "Non-Explicit Lingerie Seated", "Non-Explicit Lingerie Reclined",
  "Blazer Editorial Pose", "Jacket Editorial Pose",
];
export const entries = poses.map((displayName) => ({
  ...fixtureBase("pose", "human-editorial", bankId("pose", "human-editorial", displayName), displayName),
  data: { subjectKinds: ["human"], action: displayName, nonExplicit: true },
}));
