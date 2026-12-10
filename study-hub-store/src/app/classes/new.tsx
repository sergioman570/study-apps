import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, Chip, Field, Hero, Screen, type IconName } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { api, messageFor } from '@/lib/api';
import { useAccount } from '@/state/account';
import { refreshClasses } from '@/state/classes';

const ICONS: IconName[] = ['book', 'calculator', 'flask', 'globe', 'git-network', 'terminal', 'code-slash', 'brush', 'musical-notes', 'medkit', 'briefcase', 'language', 'create', 'school'];

export default function NewClass() {
  const c = useTheme();
  const { token, profile } = useAccount();
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [icon, setIcon] = useState<IconName>('book');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const go = async () => {
    if (!token) return router.push('/account');
    setBusy(true); setMsg('');
    try {
      const r = await api.createClass(token, { title, subject, icon, level: profile?.level ?? '', tags: subject.toLowerCase() });
      await refreshClasses();
      router.replace(`/classes/${r.classId}`);
    } catch (e) { setMsg(messageFor(e)); }
    setBusy(false);
  };
  return (
    <Screen>
      <Hero title="Make your own class" sub="For any course you’re taking. Add notes, flashcards and quiz questions. Only you can see it." icon="add-circle" />
      <Card>
        <Field testID="new-title" label="Class name" value={title} onChangeText={setTitle} placeholder="e.g. ENG 101 Essay Writing" maxLength={80} />
        <Field testID="new-subject" label="Subject (optional)" value={subject} onChangeText={setSubject} placeholder="e.g. English" maxLength={60} />
        <ThemedText type="small" themeColor="textSecondary">Icon</ThemedText>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {ICONS.map((i) => <Chip key={i} label={i.replace(/-/g, ' ')} on={icon === i} onPress={() => setIcon(i)} />)}
        </View>
        <Button testID="new-go" title="Create class" icon="checkmark" onPress={go} busy={busy} disabled={!title.trim()} />
        {msg ? <ThemedText type="small" style={{ color: c.danger }}>{msg}</ThemedText> : null}
      </Card>
    </Screen>
  );
}
