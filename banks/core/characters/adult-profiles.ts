import { bankId } from "../factories";
import { fixtureBase } from "../fixture-base";

const profiles = [
  "Adult Female Editorial Model", "Adult Male Editorial Model",
  "Adult Androgynous Editorial Model", "Adult Driver", "Adult Drift Driver",
  "Adult Crew Member", "Adult Lead Fashion Character",
  "Adult Supporting Fashion Character", "Adult Motorsport Team",
  "Adult Car-Meet Group", "Adult Club Group", "Adult Luxury Campaign Character",
  "Adult Technician", "Adult Mechanic", "Adult Designer",
  "Adult Reference-Derived Character",
];

export const entries = profiles.map((displayName) => ({
  ...fixtureBase(
    "character",
    "adult-profiles",
    bankId("character", "adult-profiles", displayName),
    displayName,
  ),
  data: {
    profileType: displayName,
    adultOnly: true,
    traits: ["clearly adult", "consistent identity"],
  },
}));
