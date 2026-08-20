import type { BankEntry, BankType } from "../schemas";

const FIXTURE_TIME = "2026-07-30T00:00:00.000Z";

export function fixtureBase<Bank extends BankType>(
  bank: Bank,
  category: string,
  id: string,
  displayName: string,
): Omit<BankEntry, "bank"> & { bank: Bank } {
  return {
    id,
    name: id,
    displayName,
    bank,
    category,
    description: `${displayName} representative fixture`,
    promptFragment: displayName.toLocaleLowerCase("en"),
    shortTags: [category],
    aliases: [],
    compatibleItems: [],
    conflictingItems: [],
    defaultStrength: 0.7,
    allowedStrengthRange: [0, 1],
    lockableProperties: ["entryId", "strength"],
    randomizationWeight: 1,
    modelNotes: {},
    isUserCreated: false,
    isFavorite: false,
    version: 1,
    createdAt: FIXTURE_TIME,
    updatedAt: FIXTURE_TIME,
  };
}
