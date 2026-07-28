import "@testing-library/jest-dom/vitest";
import "fake-indexeddb/auto";

if (!URL.createObjectURL) {
  URL.createObjectURL = vi.fn(() => "blob:test-object");
}

if (!URL.revokeObjectURL) {
  URL.revokeObjectURL = vi.fn();
}
