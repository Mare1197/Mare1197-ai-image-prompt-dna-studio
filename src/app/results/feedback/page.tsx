import { ResultFeedbackWorkspace } from "@/features/results/result-feedback-workspace";

export default async function ResultFeedbackPage({
  searchParams,
}: {
  searchParams: Promise<{ result?: string | string[] }>;
}) {
  const params = await searchParams;
  const result = Array.isArray(params.result) ? params.result[0] : params.result;
  return <ResultFeedbackWorkspace initialResultId={result ?? ""} />;
}
