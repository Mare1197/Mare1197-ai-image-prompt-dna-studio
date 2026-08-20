import { vehicleEntries } from "../factories";
export const entries = vehicleEntries("generic", [
  { name: "Generic Modified Coupe", manufacturer: "Generic", model: "Modified Coupe", bodyStyle: "coupe", generic: true },
  { name: "Generic Modified Sedan", manufacturer: "Generic", model: "Modified Sedan", bodyStyle: "sedan", generic: true },
  { name: "Generic Modified Wagon", manufacturer: "Generic", model: "Modified Wagon", bodyStyle: "wagon", generic: true },
  { name: "Generic Modified Hatchback", manufacturer: "Generic", model: "Modified Hatchback", bodyStyle: "hatchback", generic: true },
  { name: "Generic Supercar", manufacturer: "Generic", model: "Supercar", bodyStyle: "supercar", generic: true },
  { name: "Generic Drift Car", manufacturer: "Generic", model: "Drift Car", bodyStyle: "drift car", generic: true },
  { name: "Generic Track Car", manufacturer: "Generic", model: "Track Car", bodyStyle: "track car", generic: true },
  { name: "Reference-Derived Vehicle", manufacturer: "Reference", model: "Derived Vehicle", bodyStyle: "unknown", generic: true },
  { name: "Unknown Custom Vehicle", manufacturer: "Unknown", model: "Custom Vehicle", bodyStyle: "unknown", generic: true },
]);
