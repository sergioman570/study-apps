import { useState } from 'react';
import { View } from 'react-native';

import { Markdown } from '@/components/markdown';
import { ThemedText } from '@/components/themed-text';
import { Button, Card } from '@/components/ui';
import type { SelfCheck } from '@/content/types';
import { useStore } from '@/state/store';

/** Think of your answer, reveal the key, then say honestly if you had it. */
export function SelfCheckList({ items, label = 'Question' }: { items: SelfCheck[]; label?: string }) {
  return (
    <View style={{ gap: 8 }}>
      {items.map((it, i) => <One key={it.id} item={it} title={`${label} ${i + 1}`} />)}
    </View>
  );
}

function One({ item, title }: { item: SelfCheck; title: string }) {
  const { record, items } = useStore();
  const [open, setOpen] = useState(false);
  const [marked, setMarked] = useState<null | boolean>(null);
  const before = items[item.id];
  return (
    <Card>
      <ThemedText type="small" themeColor="textSecondary">{title}{before?.right ? ' · ✓ got it before' : ''}</ThemedText>
      <Markdown text={item.q} />
      {!open ? <Button kind="secondary" title="Show answer" onPress={() => setOpen(true)} /> : (
        <>
          <ThemedText type="smallBold">Answer</ThemedText>
          <Markdown text={item.key} small />
          {marked === null ? (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}><Button kind="secondary" title="Not yet" onPress={() => { setMarked(false); record(item.id, false); }} /></View>
              <View style={{ flex: 1 }}><Button title="I had it" onPress={() => { setMarked(true); record(item.id, true); }} /></View>
            </View>
          ) : <ThemedText type="small" themeColor="textSecondary">{marked ? 'Nice. Marked as known.' : 'Marked to review.'}</ThemedText>}
        </>
      )}
    </Card>
  );
}
