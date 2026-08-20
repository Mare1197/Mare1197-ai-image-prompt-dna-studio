import { vehicleEntries } from "../factories";
export const entries = vehicleEntries("honda", [
  { name: "Honda S2000 AP1", manufacturer: "Honda", model: "S2000", generation: "AP1", bodyStyle: "roadster", aliases: ["ap1 s2000"] },
  { name: "Honda NSX NA1", manufacturer: "Honda", model: "NSX", generation: "NA1", bodyStyle: "coupe", aliases: ["na1 nsx"] },
  { name: "Honda NSX-R", manufacturer: "Honda", model: "NSX-R", generation: null, bodyStyle: "coupe", aliases: ["nsxr"] },
  { name: "Honda Integra DC2", manufacturer: "Honda", model: "Integra", generation: "DC2", bodyStyle: "coupe", aliases: ["dc2 integra"] },
]);
