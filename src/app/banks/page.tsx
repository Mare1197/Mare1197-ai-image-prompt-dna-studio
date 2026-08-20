import { BankWorkspaceScreen } from "@/features/banks/bank-workspace-screen";

export default async function BanksPage({
  searchParams,
}: {
  searchParams: Promise<{ bank?: string }>;
}) {
  const { bank } = await searchParams;
  return <BankWorkspaceScreen initialBank={bank} />;
}
