import { IndexedDbObjectStore } from "./indexeddb-object-store";
import { LocalDatabase } from "./database";
import { OpfsObjectStore } from "./opfs-object-store";
import { ResilientObjectStore } from "./resilient-object-store";

let runtime:
  | {
      database: LocalDatabase;
      objectStore: ResilientObjectStore;
    }
  | undefined;

export function getLocalRuntime() {
  if (!runtime) {
    const database = new LocalDatabase();
    const indexedDbStore = new IndexedDbObjectStore(database);
    runtime = {
      database,
      objectStore: new ResilientObjectStore(
        new OpfsObjectStore(),
        indexedDbStore,
      ),
    };
  }
  return runtime;
}
