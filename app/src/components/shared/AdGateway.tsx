import { useEffect } from 'react';

export const AD_GATEWAY_PASSED_KEY = 'ad_gateway_passed';

// No-ads build: gateway removed, immediately continue.
export function AdGateway({ onContinue }: { onContinue: () => void }) {
  useEffect(() => { onContinue(); }, [onContinue]);
  return null;
}
