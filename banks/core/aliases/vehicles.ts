import { bankId } from "../factories";
import { fixtureBase } from "../fixture-base";

const aliases = [
  ["FD3S", bankId("vehicle", "mazda", "Mazda RX-7 FD")],
  ["Evo 9", bankId("vehicle", "mitsubishi", "Mitsubishi Lancer Evolution IX")],
  ["R34 GTR", bankId("vehicle", "nissan", "Nissan Skyline GT-R R34")],
  ["MK4 Supra", bankId("vehicle", "toyota", "Toyota Supra MK4")],
  ["GC8", bankId("vehicle", "subaru", "Subaru WRX STI GC8")],
  ["AP1", bankId("vehicle", "honda", "Honda S2000 AP1")],
  ["E46 M3", bankId("vehicle", "bmw", "BMW M3 E46")],
];

export const entries = aliases.map(([alias, targetEntryId]) => ({
  ...fixtureBase("alias", "vehicles", bankId("alias", "vehicles", alias), alias),
  data: { alias, targetEntryIds: [targetEntryId] },
}));
