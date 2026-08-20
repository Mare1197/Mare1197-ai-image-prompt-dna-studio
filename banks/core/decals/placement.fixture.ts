import { bankId } from "../factories";
import { fixtureBase } from "../fixture-base";
const placements = [
  "Hood", "Roof", "Trunk", "Front Bumper", "Rear Bumper", "Front Fender",
  "Rear Fender", "Doors", "Side Skirts", "Quarter Panels", "Windshield",
  "Rear Window", "Wing", "Mirrors", "Wheels", "Interior Panels",
];
export const entries = placements.map((displayName) => ({
  ...fixtureBase("decal", "placement", bankId("decal", "placement", displayName), displayName),
  data: {
    decalType: "placement option",
    placements: [displayName.toLocaleLowerCase("en")],
    textPolicy: "none",
  },
}));
