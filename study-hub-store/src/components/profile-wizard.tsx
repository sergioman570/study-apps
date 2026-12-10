import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Bar, Button, Card, Chip, Field, Hero, IconTile, RowLink } from '@/components/ui';
import { programTags, scoreClass, searchPrograms } from '@/content/programs';
import { searchSchools, type Level } from '@/content/schools';
import { useTheme } from '@/hooks/use-theme';
import { api, messageFor, type Profile } from '@/lib/api';
import { useAccount } from '@/state/account';
import { refreshClasses, toneFor, useClasses } from '@/state/classes';

const LEVELS: { v: Level; label: string; icon: 'school' | 'business' | 'library' | 'person' }[] = [
  { v: 'highschool', label: 'High school', icon: 'school' },
  { v: 'college', label: 'College', icon: 'business' },
  { v: 'university', label: 'University', icon: 'library' },
  { v: 'other', label: 'Something else', icon: 'person' },
];

/** First-run setup (and later edits): name, level, school, program, then picked-for-you classes. */
export function ProfileWizard({ initial, onDone }: { initial?: Profile | null; onDone: () => void }) {
  const c = useTheme();
  const { token, saveProfile, account } = useAccount();
  const { classes } = useClasses();
  const [step, setStep] = useState(0);
  const [name, setName] = useState(initial?.displayName ?? '');
  const [level, setLevel] = useState<Level | ''>(initial?.level ?? '');
  const [school, setSchool] = useState(initial?.school ?? '');
  const [schoolQ, setSchoolQ] = useState('');
  const [program, setProgram] = useState(initial?.program ?? '');
  const [programQ, setProgramQ] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const schools = useMemo(() => searchSchools(schoolQ, level), [schoolQ, level]);
  const programs = useMemo(() => searchPrograms(programQ, level), [programQ, level]);
  const recs = useMemo(() => {
    const tags = programTags(program);
    return (classes ?? []).filter((x) => !x.enrolled && x.visibility === 'shared' && x.access === 'public' && x.status === 'CLEARED')
      .map((x) => ({ x, s: scoreClass(x, tags, level) })).filter((r) => r.s > 0).sort((a, b) => b.s - a.s).slice(0, 6).map((r) => r.x);
  }, [classes, program, level]);

  const finish = async () => {
    setBusy(true); setMsg('');
    try {
      await saveProfile({ displayName: name.trim(), school: school.trim(), program: program.trim(), level: level || 'other' });
      if (token) for (const id of picked) await api.enroll(token, id).catch(() => {});
      await refreshClasses();
      onDone();
    } catch (e) { setMsg(messageFor(e)); }
    setBusy(false);
  };

  const steps = 5;
  const nextBtn = (ok: boolean, label = 'Next') => <Button testID="wiz-next" title={label} icon="arrow-forward" onPress={() => setStep(step + 1)} disabled={!ok} />;
  return (
    <View style={{ gap: 12 }}>
      <Bar value={(step + 1) / steps} height={6} />
      {step === 0 ? (
        <>
          <Hero title="Welcome to Ace Lab" sub="Three quick questions so we can set up your classes." icon="sparkles" />
          <Card>
            <Field testID="wiz-name" label="What should we call you?" value={name} onChangeText={setName} placeholder="First name or nickname" maxLength={60} autoFocus />
            {nextBtn(true, name.trim() ? 'Next' : 'Skip')}
          </Card>
        </>
      ) : null}
      {step === 1 ? (
        <>
          <Hero title="Where are you studying?" icon="school" tone="indigo" />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
            {LEVELS.map((l) => (
              <View key={l.v} style={{ flexBasis: '45%', flexGrow: 1 }}>
                <RowLink testID={`wiz-level-${l.v}`} icon={l.icon} tone={level === l.v ? 'purple' : 'slate'} title={l.label} onPress={() => { setLevel(l.v); setStep(2); }} />
              </View>
            ))}
          </View>
        </>
      ) : null}
      {step === 2 ? (
        <>
          <Hero title="Your school" sub={school ? `Picked: ${school}` : 'Search, or type your own.'} icon="business" tone="teal" />
          <Card>
            <Field testID="wiz-school" value={schoolQ} onChangeText={setSchoolQ} placeholder={level === 'highschool' ? 'Type your high school name' : 'Search: Algonquin, Carleton, uOttawa…'} />
            {schoolQ.trim() ? <Chip testID="wiz-school-own" label={`Use “${schoolQ.trim()}”`} on={school === schoolQ.trim()} onPress={() => setSchool(schoolQ.trim())} /> : null}
            <View style={{ gap: 8 }}>
              {level !== 'highschool' ? schools.map((s) => (
                <Chip key={s.name} testID={`wiz-school-${s.name}`} label={`${s.name} · ${s.place}`} on={school === s.name} onPress={() => setSchool(s.name)} />
              )) : null}
            </View>
            {nextBtn(true, school ? 'Next' : 'Skip for now')}
          </Card>
        </>
      ) : null}
      {step === 3 ? (
        <>
          <Hero title="Your program or grade" sub={program ? `Picked: ${program}` : 'This shapes what we recommend.'} icon="ribbon" tone="pink" />
          <Card>
            <Field testID="wiz-program" value={programQ} onChangeText={setProgramQ} placeholder="Search: networking, nursing, grade 11…" />
            {programQ.trim() ? <Chip label={`Use “${programQ.trim()}”`} on={program === programQ.trim()} onPress={() => setProgram(programQ.trim())} /> : null}
            <View style={{ gap: 8 }}>
              {programs.map((p) => <Chip key={p.name} testID={`wiz-program-${p.name}`} label={p.name} on={program === p.name} onPress={() => setProgram(p.name)} />)}
            </View>
            {nextBtn(true, program ? 'Next' : 'Skip for now')}
          </Card>
        </>
      ) : null}
      {step === 4 ? (
        <>
          <Hero title="Picked for you" sub="Tap to add. You can add more any time." icon="star" tone="amber" />
          {recs.length === 0 ? <Card><ThemedText themeColor="textSecondary">No matches yet for your program. Browse everything, or make your own class, from the Classes tab.</ThemedText></Card> : recs.map((x) => {
            const on = picked.includes(x.id);
            return (
              <RowLink key={x.id} testID={`wiz-rec-${x.id}`} icon={on ? 'checkmark' : ((x.icon || 'book') as never)} tone={on ? 'green' : toneFor(x)} title={x.title}
                subtitle={`${x.lessonCount} lessons${x.itemCount ? ` · ${x.itemCount} items` : ''}`} right={on ? 'Added' : 'Add'}
                onPress={() => setPicked(on ? picked.filter((p) => p !== x.id) : [...picked, x.id])} />
            );
          })}
          <Button testID="wiz-finish" icon="rocket" title="Let’s go" onPress={finish} busy={busy} />
          {msg ? <ThemedText type="small" style={{ color: c.danger }}>{msg}</ThemedText> : null}
        </>
      ) : null}
      {step > 0 ? <Button kind="ghost" title="Back" onPress={() => setStep(step - 1)} /> : null}
      {step === 0 && !account ? <Button kind="ghost" title="Sign in first" onPress={() => router.push('/account')} /> : null}
      {step === 0 ? <View style={{ alignItems: 'center', marginTop: 8 }}><IconTile icon="flash" size={40} /></View> : null}
    </View>
  );
}
