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
      <summary>
        Exact generation prompt
        <small>Active clean prompt · only this text is submitted</small>
      </summary>
      <div className="final-prompt-body">
        <p aria-label="Exact generation prompt">
          {providerBoundPrompt || "Your exact generation prompt will appear here."}
        </p>
        <button
          className="quiet-button"
          disabled={!providerBoundPrompt}
          onClick={copyPrompt}
          type="button"
        >
          Copy generation prompt
        </button>
      </div>
    </details>
  );
}
