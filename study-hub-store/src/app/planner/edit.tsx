import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, Chip, Field, Hero, Screen, SectionTitle } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { api, messageFor, type PlanItem, type PlanKind } from '@/lib/api';
import { useAccount } from '@/state/account';
import { codeOf, useClasses } from '@/state/classes';
import { KIND_META, refreshPlanner, usePlanner } from '@/state/planner';

const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const hm = (t: number) => { const d = new Date(t); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
function parse(date: string, time: string) {
  const dm = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(date.trim());
  const tm = /^(\d{1,2}):(\d{2})\s*(am|pm)?$/i.exec(time.trim() || '09:00');
  if (!dm || !tm) return null;
  let h = Number(tm[1]);
  if (tm[3]) h = (h % 12) + (tm[3].toLowerCase() === 'pm' ? 12 : 0);
  const d = new Date(Number(dm[1]), Number(dm[2]) - 1, Number(dm[3]), h, Number(tm[2]));
  return Number.isNaN(d.getTime()) || h > 23 || Number(tm[2]) > 59 ? null : d.getTime();
}
const numOrNull = (s: string) => { const n = Number(s.replace('%', '').trim()); return s.trim() === '' || !Number.isFinite(n) ? null : n; };

export default function PlannerEdit() {
  const c = useTheme();
  const { id, at: atParam } = useLocalSearchParams<{ id?: string; at?: string }>();
  const { token } = useAccount();
  const { items } = usePlanner();
  const { classes } = useClasses();
  const existing: PlanItem | undefined = id ? items?.find((i) => i.id === id) : undefined;
  const [opened] = useState(() => Date.now());
  const start = existing?.at ?? (Number(atParam) || opened);

  const [kind, setKind] = useState<PlanKind>(existing?.kind ?? 'assignment');
  const [title, setTitle] = useState(existing?.title ?? '');
  const [course, setCourse] = useState(existing?.course ?? '');
  const [date, setDate] = useState(ymd(start));
  const [time, setTime] = useState(hm(start));
  const [end, setEnd] = useState(existing?.endAt ? hm(existing.endAt) : '');
  const [weekly, setWeekly] = useState(existing?.repeat === 'weekly');
  const [until, setUntil] = useState(existing?.until ? ymd(existing.until) : '');
  const [location, setLocation] = useState(existing?.location ?? '');
  const [weight, setWeight] = useState(existing?.weight != null ? String(existing.weight) : '');
  const [score, setScore] = useState(existing?.score != null ? String(existing.score) : '');
  const [outOf, setOutOf] = useState(existing?.outOf != null ? String(existing.outOf) : '');
  const [done, setDone] = useState(existing?.done ?? false);
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const codes = [...new Set((classes ?? []).filter((x) => x.enrolled).map((x) => codeOf(x)).filter(Boolean) as string[])].sort();
  const graded = kind === 'assignment' || kind === 'exam';

  async function save() {
    const at = parse(date, time);
    if (!title.trim()) return setMsg('Give it a name.');
    if (at === null) return setMsg('Date must look like 2026-12-17 and time like 14:00.');
    const endAt = end ? parse(date, end) : null;
    if (end && (endAt === null || endAt < at)) return setMsg('End time must be after the start.');
    const untilAt = weekly && until ? parse(until, '23:59') : null;
    if (weekly && until && untilAt === null) return setMsg('Repeat-until date must look like 2026-12-11.');
    if (!token) return;
    setBusy(true); setMsg('');
    const body = { kind, title: title.trim(), course: course.trim().toUpperCase(), at, endAt, repeat: weekly ? 'weekly' as const : '' as const, until: untilAt, location: location.trim(), weight: graded ? numOrNull(weight) : null, score: graded ? numOrNull(score) : null, outOf: graded ? numOrNull(outOf) : null, done, notes: notes.trim() };
    try {
      if (existing) await api.editPlan(token, existing.id, body); else await api.addPlan(token, body);
      await Promise.resolve(refreshPlanner()).catch(() => {});
      setBusy(false);
      if (router.canGoBack()) router.back(); else router.replace('/plan');
    } catch (e) { setMsg(messageFor(e)); setBusy(false); }
  }
  async function remove() {
    if (!token || !existing) return;
    setBusy(true);
    try { await api.deletePlan(token, existing.id); await refreshPlanner(); router.back(); } catch (e) { setMsg(messageFor(e)); setBusy(false); }
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: existing ? 'Edit' : 'Add to planner' }} />
      <Hero title={existing ? existing.title : 'Add to your plan'} sub="Private to your account." icon={KIND_META[kind].icon} tone={KIND_META[kind].tone} />
      <Card>
        <View style={styles.chips}>
          {(Object.keys(KIND_META) as PlanKind[]).map((k) => <Chip key={k} testID={`kind-${k}`} label={KIND_META[k].label} on={kind === k} onPress={() => setKind(k)} />)}
        </View>
        <Field testID="plan-title" label="Name" placeholder={kind === 'class' ? 'Lecture' : kind === 'exam' ? 'Final exam' : 'Lab 9 report'} value={title} onChangeText={setTitle} />
        <Field testID="plan-course" label="Course code" placeholder="CST8182" autoCapitalize="characters" value={course} onChangeText={setCourse} />
        {codes.length ? <View style={styles.chips}>{codes.map((x) => <Chip key={x} label={x} on={course.toUpperCase() === x} onPress={() => setCourse(x)} />)}</View> : null}
        <View style={styles.row}>
          <View style={{ flex: 3 }}><Field testID="plan-date" label="Date" placeholder="2026-12-17" value={date} onChangeText={setDate} /></View>
          <View style={{ flex: 2 }}><Field testID="plan-time" label={kind === 'assignment' ? 'Due time' : 'Start'} placeholder="14:00" value={time} onChangeText={setTime} /></View>
          {kind !== 'assignment' ? <View style={{ flex: 2 }}><Field testID="plan-end" label="End" placeholder="16:00" value={end} onChangeText={setEnd} /></View> : null}
        </View>
        {kind === 'class' || kind === 'event' ? (
          <>
            <View style={styles.chips}><Chip testID="plan-weekly" label="Repeats weekly" on={weekly} onPress={() => setWeekly(!weekly)} /></View>
            {weekly ? <Field testID="plan-until" label="Repeat until (optional)" placeholder="2026-12-11" value={until} onChangeText={setUntil} /> : null}
          </>
        ) : null}
        <Field label="Where (optional)" placeholder="Room T113" value={location} onChangeText={setLocation} />
      </Card>

      {graded ? (
        <>
          <SectionTitle>Grade</SectionTitle>
          <Card>
            <View style={styles.row}>
              <View style={{ flex: 1 }}><Field testID="plan-weight" label="Worth (% of course)" placeholder="30" keyboardType="decimal-pad" value={weight} onChangeText={setWeight} /></View>
              <View style={{ flex: 1 }}><Field testID="plan-score" label="Score" placeholder="41" keyboardType="decimal-pad" value={score} onChangeText={setScore} /></View>
              <View style={{ flex: 1 }}><Field testID="plan-outof" label="Out of" placeholder="50" keyboardType="decimal-pad" value={outOf} onChangeText={setOutOf} /></View>
            </View>
            <View style={styles.chips}><Chip testID="plan-done" label={kind === 'exam' ? 'Written' : 'Handed in'} on={done} onPress={() => setDone(!done)} /></View>
          </Card>
        </>
      ) : null}

      <Field label="Notes (optional)" multiline value={notes} onChangeText={setNotes} style={{ minHeight: 80, textAlignVertical: 'top', paddingTop: 12 }} />
      {msg ? <ThemedText testID="plan-msg" style={{ color: c.danger }}>{msg}</ThemedText> : null}
      <Button testID="plan-save" icon="checkmark" title={existing ? 'Save changes' : 'Add'} onPress={save} busy={busy} />
      {existing ? <Button testID="plan-delete" kind="ghost" icon="trash" title="Remove from planner" onPress={remove} disabled={busy} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  row: { flexDirection: 'row', gap: 10 },
});
