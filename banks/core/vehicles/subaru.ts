import { vehicleEntries } from "../factories";
export const entries = vehicleEntries("subaru", [
  { name: "Subaru BRZ", manufacturer: "Subaru", model: "BRZ", bodyStyle: "coupe", aliases: ["brz"] },
  { name: "Subaru WRX STI GC8", manufacturer: "Subaru", model: "WRX STI", generation: "GC8", bodyStyle: "sedan", aliases: ["gc8"] },
  { name: "Subaru WRX STI Blobeye", manufacturer: "Subaru", model: "WRX STI", generation: "Blobeye", bodyStyle: "sedan", aliases: ["blobeye sti"] },
]);
