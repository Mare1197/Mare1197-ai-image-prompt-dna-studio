import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { BankEntry } from "@studio/banks";
import { createPromptDNA } from "@studio/prompt-dna";
import type { HumanId } from "@studio/shared-types";
import { resetWorkspaceStoreForTests } from "@/features/workspace/workspace-store";
import type {
  BankBrowserSource,
  UserBankEntryInput,
} from "./bank-browser-source";
import { BankWorkspaceScreen } from "./bank-workspace-screen";

function entry(
  id: string,
  displayName: string,
  overrides: Partial<BankEntry> = {},
): BankEntry {
  return {
    id,
    name: displayName.toLocaleLowerCase("en").replace(/\s+/g, "-"),
    displayName,
    bank: "style",
    category: "cinematic",
    description: `${displayName} description`,
    promptFragment: displayName,
    shortTags: ["cinematic", "controlled"],
    aliases: [],
    compatibleItems: [],
    conflictingItems: [],
    lockableProperties: ["styles"],
    isUserCreated: false,
    isFavorite: false,
    version: 1,
    createdAt: "2026-07-30T00:00:00.000Z",
    updatedAt: "2026-07-30T00:00:00.000Z",
    ...overrides,
  };
}

describe("modular bank workspace", () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetWorkspaceStoreForTests();
  });

  it("searches, favorites, locks, excludes, and creates user entries through an injected source", async () => {
    const entries = [
      entry("style-cinematic-realism", "Cinematic Realism"),
      entry("style-auteur-cinema", "Auteur Cinema"),
    ];
    const loadCategory = vi.fn(async () =>
      entries.map((item) => ({ ...item })),
    );
    const setFavorite = vi.fn(async (entryId: string, favorite: boolean) => {
      const target = entries.find((item) => item.id === entryId);
      if (target) target.isFavorite = favorite;
    });
    const createUserEntry = vi.fn(
      async (template: BankEntry, input: UserBankEntryInput) => {
        const created = entry("user-neon-noir", input.displayName, {
          description: input.description,
          promptFragment: input.promptFragment,
          shortTags: input.shortTags,
          isUserCreated: true,
          ...(template.bank === "style" ? {} : { bank: template.bank }),
        });
        entries.push(created);
        return created;
      },
    );
    const source: BankBrowserSource = {
      listCategories: () => [
        { bank: "style", category: "cinematic", version: 1 },
      ],
      loadCategory,
      setFavorite,
      createUserEntry,
      listSavedProfiles: vi.fn(async () => []),
      saveSubjectProfile: vi.fn(),
      applySavedProfile: vi.fn(),
    };

    render(<BankWorkspaceScreen source={source} />);

    expect(
      await screen.findByText("Cinematic Realism"),
    ).toBeInTheDocument();
    fireEvent.change(
      screen.getByRole("searchbox", {
        name: /search current bank category/i,
      }),
      { target: { value: "Auteur" } },
    );
    expect(screen.getByText("Auteur Cinema")).toBeInTheDocument();
    expect(screen.queryByText("Cinematic Realism")).not.toBeInTheDocument();

    fireEvent.change(
      screen.getByRole("searchbox", {
        name: /search current bank category/i,
      }),
      { target: { value: "" } },
    );
    fireEvent.click(
      screen.getByRole("button", { name: /lock cinematic realism/i }),
    );
    expect(screen.getByText("Locked")).toBeInTheDocument();

    const auteurCard = screen.getByText("Auteur Cinema").closest("article");
    expect(auteurCard).not.toBeNull();
    fireEvent.contextMenu(auteurCard!);
    expect(screen.getByText("Excluded")).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", {
        name: /add cinematic realism to favorites/i,
      }),
    );
    await waitFor(() =>
      expect(setFavorite).toHaveBeenCalledWith(
        "style-cinematic-realism",
        true,
      ),
    );
    expect(
      await screen.findByRole("button", {
        name: /remove cinematic realism from favorites/i,
      }),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /new user entry/i }),
    );
    const dialog = screen.getByRole("dialog", {
      name: /create a user bank entry/i,
    });
    fireEvent.change(within(dialog).getByLabelText(/^name$/i), {
      target: { value: "Neon Noir" },
    });
    fireEvent.change(within(dialog).getByLabelText(/description/i), {
      target: { value: "Controlled neon noir styling" },
    });
    fireEvent.change(within(dialog).getByLabelText(/prompt fragment/i), {
      target: { value: "neon noir with controlled contrast" },
    });
    fireEvent.change(within(dialog).getByLabelText(/tags/i), {
      target: { value: "neon, noir" },
    });
    fireEvent.click(
      within(dialog).getByRole("button", { name: /save user entry/i }),
    );

    await waitFor(() => expect(createUserEntry).toHaveBeenCalledTimes(1));
    expect(await screen.findByText("Neon Noir")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /my entries/i }));
    expect(screen.getByText("Neon Noir")).toBeInTheDocument();
    expect(screen.queryByText("Auteur Cinema")).not.toBeInTheDocument();
  });

  it("saves a locked character profile and explicitly adds the reloaded profile to Prompt DNA", async () => {
    const character = entry(
      "character-adult-editorial",
      "Adult Editorial Model",
      {
        bank: "character",
        category: "adult-profiles",
      },
    ) as BankEntry & {
      data: {
        profileType: string;
        adultOnly: boolean;
        traits: string[];
      };
    };
    character.data = {
      profileType: "Adult Editorial Model",
      adultOnly: true,
      traits: ["clearly adult", "consistent identity"],
    };
    const profiles: Array<{
      id: string;
      kind: "character";
      name: string;
      sourceEntryId: string;
      sourceEntryVersion: number;
      exactIdentityLock: boolean;
      revision: number;
      updatedAt: string;
    }> = [];
    const saveSubjectProfile = vi.fn(
      async (_entry: BankEntry, exactIdentityLock: boolean) => {
        const profile = {
          id: "character-profile:character-adult-editorial",
          kind: "character" as const,
          name: "Adult Editorial Model",
          sourceEntryId: character.id,
          sourceEntryVersion: 1,
          exactIdentityLock,
          revision: 1,
          updatedAt: "2026-07-31T00:00:00.000Z",
        };
        profiles.push(profile);
        return profile;
      },
    );
    const applySavedProfile = vi.fn(async () => ({
      profile: profiles[0],
      dna: createPromptDNA(),
      addedEntityId: "human-from-profile" as HumanId,
    }));
    const source: BankBrowserSource = {
      listCategories: () => [
        {
          bank: "character",
          category: "adult-profiles",
          version: 1,
        },
      ],
      loadCategory: vi.fn(async () => [character]),
      setFavorite: vi.fn(),
      createUserEntry: vi.fn(),
      listSavedProfiles: vi.fn(async () => [...profiles]),
      saveSubjectProfile,
      applySavedProfile,
    };

    render(<BankWorkspaceScreen initialBank="character" source={source} />);

    expect(
      await screen.findByText("Adult Editorial Model"),
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: /lock adult editorial model/i }),
    );
    fireEvent.click(
      screen.getByRole("button", {
        name: /save character profile with exact identity/i,
      }),
    );

    await waitFor(() =>
      expect(saveSubjectProfile).toHaveBeenCalledWith(character, true),
    );
    const savedPanel = screen.getByRole("heading", {
      name: /saved character profiles/i,
    }).closest("section");
    expect(savedPanel).not.toBeNull();
    fireEvent.click(
      within(savedPanel!).getByRole("button", {
        name: /add to prompt dna/i,
      }),
    );
    await waitFor(() =>
      expect(applySavedProfile).toHaveBeenCalledWith(
        "character",
        "character-profile:character-adult-editorial",
      ),
    );
    expect(
      await screen.findByText(/existing subjects and locks were preserved/i),
    ).toBeInTheDocument();
  });
});
