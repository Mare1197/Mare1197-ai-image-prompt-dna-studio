"use client";

interface FinalPromptPreviewProps {
  providerBoundPrompt: string;
}

export function FinalPromptPreview({ providerBoundPrompt }: FinalPromptPreviewProps) {
  const copyPrompt = async () => {
    await navigator.clipboard.writeText(providerBoundPrompt);
  };

  return (
    <details className="final-prompt-preview" open>
      <summary>Exact final prompt</summary>
      <div className="final-prompt-body">
        <p aria-label="Exact final prompt">
          {providerBoundPrompt || "Your exact provider-bound prompt will appear here."}
        </p>
        <button
          className="quiet-button"
          disabled={!providerBoundPrompt}
          onClick={copyPrompt}
          type="button"
        >
          Copy final prompt
        </button>
      </div>
    </details>
  );
}
