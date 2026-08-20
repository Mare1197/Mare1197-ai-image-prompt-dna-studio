import { vehicleEntries } from "../factories";
export const entries = vehicleEntries("toyota", [
  { name: "Toyota Supra MK4", manufacturer: "Toyota", model: "Supra", generation: "MK4", bodyStyle: "coupe", aliases: ["mk4 supra", "a80 supra"] },
  { name: "Toyota GR Supra", manufacturer: "Toyota", model: "GR Supra", generation: "A90", bodyStyle: "coupe", aliases: ["a90 supra"] },
  { name: "Toyota MR2 SW20", manufacturer: "Toyota", model: "MR2", generation: "SW20", bodyStyle: "coupe", aliases: ["sw20"] },
  { name: "Toyota AE86 Trueno", manufacturer: "Toyota", model: "AE86 Trueno", generation: "AE86", bodyStyle: "hatchback", aliases: ["ae86", "hachiroku"] },
  { name: "Toyota Chaser JZX100", manufacturer: "Toyota", model: "Chaser", generation: "JZX100", bodyStyle: "sedan", aliases: ["jzx100 chaser"] },
  { name: "Toyota Mark II", manufacturer: "Toyota", model: "Mark II", generation: null, bodyStyle: "sedan", aliases: ["mark 2"] },
]);
