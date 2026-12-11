import { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { Chip, Empty, Field, Loading, RowLink, Screen, SectionTitle } from '@/components/ui';
import { programTags, scoreClass } from '@/content/programs';
import { useAccount } from '@/state/account';
import { toneFor, codeOf, useClasses } from '@/state/classes';

const LEVELS = [['', 'All levels'], ['highschool', 'High school'], ['college', 'College'], ['university', 'University']] as const;

export default function Browse() {
  const { profile, account } = useAccount();
  const { classes } = useClasses();
  const [q, setQ] = useState('');
  const [fam, setFam] = useState('');
  const [lvl, setLvl] = useState<string>('');

  const list = useMemo(() => (classes ?? []).filter((c) => c.access !== 'personal' && c.visibility === 'shared'), [classes]);
  const families = useMemo(() => [...new Set(list.map((c) => c.family || 'Other'))].sort(), [list]);
  const shown = useMemo(() => {
    const k = q.trim().toLowerCase();
    const tags = profile ? programTags(profile.program) : '';
    return list
      .filter((c) => (!fam || (c.family || 'Other') === fam) && (!lvl || !c.level || c.level === lvl))
      .filter((c) => !k || `${c.title} ${c.subject} ${c.tags} ${c.summary}`.toLowerCase().includes(k))
      .sort((a, b) => scoreClass(b, tags, profile?.level ?? '') - scoreClass(a, tags, profile?.level ?? '') || a.title.localeCompare(b.title));
  }, [list, q, fam, lvl, profile]);
  const groups = useMemo(() => {
    const m = new Map<string, typeof shown>();
    for (const c of shown) { const f = c.family || 'Other'; m.set(f, [...(m.get(f) ?? []), c]); }
    return [...m.entries()];
  }, [shown]);

  if (!account) return <Screen><Empty icon="lock-closed" title="Sign in to browse classes" /></Screen>;
  return (
    <Screen>
      <Field testID="browse-search" placeholder="Search: networking, biology, essay…" value={q} onChangeText={setQ} autoCapitalize="none" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {LEVELS.map(([v, l]) => <Chip key={v} label={l} on={lvl === v} onPress={() => setLvl(v)} />)}
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        <Chip label="All subjects" on={!fam} onPress={() => setFam('')} />
        {families.map((f) => <Chip key={f} label={f} on={fam === f} onPress={() => setFam(f)} />)}
      </ScrollView>
      {classes === null ? <Loading /> : shown.length === 0 ? <Empty icon="search" title="Nothing matches yet" sub="More subjects are added all the time. You can also make your own class." /> : groups.map(([f, cs]) => (
        <View key={f} style={{ gap: 10 }}>
          <SectionTitle>{f}</SectionTitle>
          {cs.map((c) => (
            <RowLink key={c.id} testID={`browse-${c.id}`} href={`/classes/${c.id}`} icon={(c.icon || 'book') as never} tone={toneFor(c)} kicker={codeOf(c)} title={c.title}
              subtitle={`${c.lessonCount} lessons${c.itemCount ? ` · ${c.itemCount} items` : ''}${c.enrolled ? ' · added' : ''}`}
              badge={c.status === 'DRAFT' ? 'DRAFT · OWNER/ADMIN ONLY' : c.access === 'code' ? 'JOIN CODE CLASS' : undefined} />
          ))}
        </View>
      ))}
    </Screen>
  );
}
