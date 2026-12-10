import { Redirect, router } from 'expo-router';

import { ProfileWizard } from '@/components/profile-wizard';
import { Screen } from '@/components/ui';
import { useAccount } from '@/state/account';

export default function Onboarding() {
  const { account, ready } = useAccount();
  if (ready && !account) return <Redirect href="/account" />;
  return (
    <Screen edges={['top', 'bottom', 'left', 'right']}>
      <ProfileWizard onDone={() => router.replace('/')} />
    </Screen>
  );
}
