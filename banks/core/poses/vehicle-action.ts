import { bankId } from "../factories";
import { fixtureBase } from "../fixture-base";
const poses = [
  "Parked", "Idling", "Rolling", "Accelerating", "Cornering", "Drifting",
  "Tandem Drifting", "Burnout", "Pit Action",
];
export const entries = poses.map((displayName) => ({
  ...fixtureBase("pose", "vehicle-action", bankId("pose", "vehicle-action", displayName), displayName),
  data: { subjectKinds: ["vehicle"], action: displayName, nonExplicit: true },
}));
