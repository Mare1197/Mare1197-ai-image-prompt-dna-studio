import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

export function QuotaPrivacyNotice() {
  return (
    <Alert className="quota-privacy-notice">
      <AlertTitle>Provider and privacy</AlertTitle>
      <AlertDescription>
        Preparation stays on this device. When generation is connected and you confirm it,
        the exact prompt and chosen references will be sent to the selected provider and may
        count against the chosen provider&apos;s quota.
      </AlertDescription>
    </Alert>
  );
}
