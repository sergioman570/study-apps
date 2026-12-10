import { router } from 'expo-router';

import { ProfileWizard } from '@/components/profile-wizard';
import { Screen } from '@/components/ui';
import { useAccount } from '@/state/account';

export default function ProfileScreen() {
  const { profile } = useAccount();
  return (
    <Screen>
      <ProfileWizard initial={profile} onDone={() => router.back()} />
    </Screen>
  );
}
