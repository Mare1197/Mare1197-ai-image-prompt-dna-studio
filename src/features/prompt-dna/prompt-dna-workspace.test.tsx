import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import {
  createPromptDNA,
  type PromptDNA,
} from "../../../packages/prompt-dna/src";
import type {
  BankEntryId,
  CreatureId,
  HumanId,
  VehicleId,
} from "../../../packages/shared-types/src";
import type {
  PromptDnaWorkspacePersistence,
} from "./prompt-dna-workspace-persistence";
import { PromptDnaWorkspace } from "./prompt-dna-workspace";
import { resetWorkspaceStoreForTests } from "@/features/workspace/workspace-store";

describe("Prompt DNA workspace", () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetWorkspaceStoreForTests();
  });

  it("recomposes the clean prompt live after an editable DNA field changes", async () => {
    const save = vi.fn(async () => undefined);
    const persistence: PromptDnaWorkspacePersistence = {
      load: vi.fn(async () => null),
      save,
      generateDefaultVariations: vi.fn(async () => []),
    };
    const initialDna = createPromptDNA({
      originalPrompt: "An automotive launch portrait",
      goal: {
        title: "Automotive launch",
        intent: "Create a restrained hero image",
      },
      now: "2026-07-31T08:00:00.000Z",
    });

    render(
      <PromptDnaWorkspace
        initialDna={initialDna}
        persistence={persistence}
      />,
    );

    expect(
      screen.getByRole("heading", { name: "Prompt DNA" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("region", {
        name: "Composed clean render prompt",
      }),
    ).toHaveTextContent(/create a restrained hero image/i);

    fireEvent.change(screen.getByLabelText("Goal intent"), {
      target: { value: "Create a precise night campaign image" },
    });

    await waitFor(() =>
      expect(
        screen.getByRole("region", {
          name: "Composed clean render prompt",
        }),
      ).toHaveTextContent(/create a precise night campaign image/i),
    );
    await waitFor(() => expect(save).toHaveBeenCalled());
  });

  it("builds a new document while retaining the untouched rough input as evidence", async () => {
    const persistence: PromptDnaWorkspacePersistence = {
      load: vi.fn(async () => null),
      save: vi.fn(async () => undefined),
      generateDefaultVariations: vi.fn(async () => []),
    };
    render(<PromptDnaWorkspace persistence={persistence} />);
    await waitFor(() => expect(persistence.load).toHaveBeenCalled());

    const rough = "A colossal creature beside a classic coupe at blue hour";
    fireEvent.change(screen.getByLabelText("Rough image brief"), {
      target: { value: rough },
    });
    fireEvent.click(screen.getByRole("button", { name: "Build DNA" }));

    expect(screen.getByText(/Original evidence:/i).parentElement).toHaveTextContent(
      rough,
    );
    expect(screen.getByLabelText("Goal title")).toHaveValue(
      "A colossal creature beside a classic coupe at blue hour",
    );
    expect(
      screen.getByRole("heading", { name: /structured subjects/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/no human subject in this dna/i)).toBeInTheDocument();
    expect(
      screen.getByText(/no creature subject in this dna/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/no vehicle in this dna/i)).toBeInTheDocument();
    await waitFor(() => expect(persistence.save).toHaveBeenCalled());
  });

  it("controls document, human, creature, and vehicle state from the accessible matrix", async () => {
    const persistence: PromptDnaWorkspacePersistence = {
      load: vi.fn(async () => null),
      save: vi.fn(async () => undefined),
      generateDefaultVariations: vi.fn(async () => []),
    };
    render(
      <PromptDnaWorkspace
        initialDna={stateMatrixDna()}
        persistence={persistence}
      />,
    );

    expect(
      screen.getByRole("heading", { name: "All structured field states" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/targets$/, { selector: "span" }),
    ).toBeInTheDocument();

    const cameraLock = screen.getByLabelText(
      /Document, Camera, document\/camera lock state/i,
    );
    fireEvent.change(cameraLock, { target: { value: "approximate" } });
    expect(cameraLock).toHaveValue("approximate");

    const humanRootLock = screen.getByLabelText(
      /Human.*Ava, Entire human, human:human-1\/ lock state/i,
    );
    fireEvent.change(humanRootLock, { target: { value: "exact" } });
    expect(humanRootLock).toHaveValue("exact");
    expect(
      screen.getByLabelText(
        /Human.*Ava, Name, human:human-1\/identity\/name lock state/i,
      ),
    ).toHaveValue("exact");

    const creatureRandomization = screen.getByLabelText(
      /Creature.*Sentinel, Surface, creature:creature-1\/surface randomization state/i,
    );
    fireEvent.change(creatureRandomization, {
      target: { value: "required" },
    });
    expect(creatureRandomization).toHaveValue("required");

    const vehicleExcluded = screen.getByLabelText(
      /Vehicle.*Mazda RX-7, Wrap, vehicle:vehicle-1\/wrap excluded/i,
    );
    fireEvent.click(vehicleExcluded);
    expect(vehicleExcluded).toBeChecked();

    await waitFor(() => expect(persistence.save).toHaveBeenCalled());
  }, 15_000);
});

function stateMatrixDna(): PromptDNA {
  const dna = createPromptDNA({
    originalPrompt: "Ava, Sentinel, and a wrapped Mazda RX-7",
    goal: {
      title: "State matrix",
      intent: "Verify structured field controls",
    },
    now: "2026-07-31T08:00:00.000Z",
  });
  dna.camera = {
    entryId: null,
    description: "Controlled camera",
    details: [],
    lens: "35mm",
    angle: "eye level",
  };
  dna.humans.push({
    id: "human-1" as HumanId,
    kind: "human",
    role: "primary",
    identity: {
      profileId: null,
      name: "Ava",
      description: null,
    },
    adultStatus: "adult-confirmed",
    appearance: {
      agePresentation: "adult",
      hair: "black",
      features: [],
    },
    wardrobe: {
      outfitId: null,
      garments: [],
      stylingNotes: [],
    },
    footwear: {
      entryId: "footwear-low" as BankEntryId,
      silhouette: "low-profile-sneaker",
      soleProfile: "thin",
      color: "black",
      materialId: null,
    },
    pose: null,
    styleSelections: [],
  });
  dna.creatures.push({
    id: "creature-1" as CreatureId,
    kind: "creature",
    role: "secondary",
    identity: {
      profileId: null,
      name: "Sentinel",
      creatureType: "guardian",
      description: null,
    },
    anatomy: {
      bodyPlan: "quadruped",
      traits: [],
    },
    scale: null,
    surface: {
      materialIds: [],
      description: "graphite plates",
    },
    pose: null,
    styleSelections: [],
  });
  dna.vehicles.push({
    id: "vehicle-1" as VehicleId,
    role: "primary",
    baseVehicle: {
      bankEntryId: null,
      manufacturer: "Mazda",
      model: "RX-7",
      generation: "FD",
      yearRange: null,
      userCreated: false,
    },
    modification: {
      level: "street-tuned",
      bodyKitId: null,
      aeroIds: [],
      stance: null,
      notes: [],
    },
    wheels: null,
    paint: null,
    wrap: {
      entryId: null,
      description: "satin charcoal",
      coverage: "full",
    },
    livery: null,
    decals: [],
    styleSelections: [],
  });
  return dna;
}
