import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Badge, Bar, Button, Card, Empty, Hero, IconTile, Loading, RowLink, Screen, SectionTitle } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { useAccount } from '@/state/account';
import { countdown, courseGrade, DAY, fmtDay, fmtTime, KIND_META, occurrences, sameDay, startOfDay, usePlanner } from '@/state/planner';

const WEEK = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export default function PlanScreen() {
  const c = useTheme();
  const { account } = useAccount();
  const { items } = usePlanner();
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1).getTime(); });
  const [day, setDay] = useState(() => startOfDay(Date.now()));
  const [now] = useState(() => Date.now());

  const m = new Date(month);
  const first = new Date(m.getFullYear(), m.getMonth(), 1);
  const gridStart = first.getTime() - first.getDay() * DAY;
  const next = new Date(m.getFullYear(), m.getMonth() + 1, 1).getTime();
  const cells = Array.from({ length: Math.ceil((first.getDay() + (next - first.getTime()) / DAY) / 7) * 7 }, (_, i) => startOfDay(gridStart + i * DAY + 3_600_000 * 3));
  const occ = useMemo(() => (items ? occurrences(items, cells[0], cells[cells.length - 1] + DAY) : []), [items, cells[0]]); // eslint-disable-line react-hooks/exhaustive-deps
  const today = occ.filter((o) => sameDay(o.at, day));
  const exams = (items ?? []).filter((i) => i.kind === 'exam' && i.at >= startOfDay(now)).sort((a, b) => a.at - b.at).slice(0, 4);
  const due = items ? occurrences(items.filter((i) => i.kind === 'assignment' && !i.done), startOfDay(now), now + 14 * DAY) : [];
  const courses = [...new Set((items ?? []).map((i) => i.course).filter(Boolean))].sort();

  if (!account) return <Screen edges={['top', 'left', 'right']}><Empty icon="calendar" title="Your study planner" sub="Sign in to keep your class schedule, assignments, exams and grades in one place."><Button title="Sign in" onPress={() => router.push('/account')} /></Empty></Screen>;
  if (!items) return <Screen edges={['top', 'left', 'right']}><Loading /></Screen>;

  return (
    <Screen edges={['top', 'left', 'right']}>
      <Hero title="Plan" sub="Schedule, due dates, exams and grades. Only you can see this." icon="calendar" tone="purple"
        right={<Pressable testID="plan-add" accessibilityRole="button" accessibilityLabel="Add to planner" onPress={() => router.push({ pathname: '/planner/edit', params: { at: String(day + 9 * 3_600_000) } })}><IconTile icon="add" tone="pink" size={44} /></Pressable>} />

      {exams.length ? (
        <>
          <SectionTitle>Exam countdown</SectionTitle>
          <View style={styles.exams}>
            {exams.map((e) => (
              <Pressable key={e.id} testID={`exam-${e.id}`} style={[styles.exam, { borderColor: c.accent, backgroundColor: c.backgroundElement }]} onPress={() => router.push({ pathname: '/planner/edit', params: { id: e.id } })}>
                <ThemedText type="smallBold" style={{ color: c.accent2, letterSpacing: 1.2, fontSize: 12 }}>{e.course || 'EXAM'}</ThemedText>
                <ThemedText type="subtitle" style={{ fontSize: 26, lineHeight: 30 }}>{countdown(e.at, now)}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>{e.title} · {fmtDay(e.at)}</ThemedText>
              </Pressable>
            ))}
          </View>
        </>
      ) : null}

      <Card>
        <View style={styles.monthRow}>
          <Pressable accessibilityLabel="Previous month" testID="cal-prev" onPress={() => setMonth(new Date(m.getFullYear(), m.getMonth() - 1, 1).getTime())} hitSlop={12}><Ionicons name="chevron-back" size={22} color={c.accent2} /></Pressable>
          <ThemedText type="smallBold" style={{ fontSize: 17 }} testID="cal-month">{m.toLocaleDateString([], { month: 'long', year: 'numeric' })}</ThemedText>
          <Pressable accessibilityLabel="Next month" testID="cal-next" onPress={() => setMonth(next)} hitSlop={12}><Ionicons name="chevron-forward" size={22} color={c.accent2} /></Pressable>
        </View>
        <View style={styles.grid}>
          {WEEK.map((w, i) => <ThemedText key={`h${i}`} type="small" themeColor="textSecondary" style={styles.head}>{w}</ThemedText>)}
          {cells.map((t) => {
            const inMonth = new Date(t).getMonth() === m.getMonth();
            const sel = sameDay(t, day), isToday = sameDay(t, now);
            const kinds = [...new Set(occ.filter((o) => sameDay(o.at, t)).map((o) => o.item.kind))];
            return (
              <Pressable key={t} testID={`cal-${new Date(t).getDate()}-${inMonth ? 'in' : 'out'}`} onPress={() => setDay(t)} style={styles.cell}>
                <View style={[styles.dayDot, sel && { backgroundColor: c.accent }, !sel && isToday && { borderWidth: 1, borderColor: c.accent2 }]}>
                  <ThemedText type="small" style={{ color: sel ? '#fff' : inMonth ? c.text : c.textSecondary, opacity: inMonth ? 1 : 0.45, fontWeight: isToday || sel ? '700' : '400' }}>{new Date(t).getDate()}</ThemedText>
                </View>
                <View style={styles.dots}>
                  {kinds.slice(0, 3).map((k) => <View key={k} style={[styles.dot, { backgroundColor: k === 'exam' ? c.danger : k === 'assignment' ? c.success : k === 'class' ? c.accent2 : c.warn }]} />)}
                </View>
              </Pressable>
            );
          })}
        </View>
      </Card>

      <SectionTitle>{fmtDay(day)}</SectionTitle>
      {today.length ? today.map(({ item, at }) => (
        <RowLink key={`${item.id}-${at}`} testID={`plan-item-${item.id}`} icon={KIND_META[item.kind].icon} tone={KIND_META[item.kind].tone} kicker={item.course || KIND_META[item.kind].label.toUpperCase()}
          title={item.title} subtitle={`${fmtTime(at)}${item.endAt ? `–${fmtTime(at + (item.endAt - item.at))}` : ''}${item.location ? ` · ${item.location}` : ''}`}
          right={item.done ? '✓' : undefined} onPress={() => router.push({ pathname: '/planner/edit', params: { id: item.id } })} />
      )) : <Card><ThemedText themeColor="textSecondary">Nothing on this day. Tap + to add a class, assignment, exam or event.</ThemedText></Card>}

      {due.length ? (
        <>
          <SectionTitle>Due in the next 2 weeks</SectionTitle>
          {due.map(({ item, at }) => (
            <RowLink key={`d-${item.id}-${at}`} icon="document-text" tone="teal" kicker={item.course || undefined} title={item.title}
              subtitle={`${fmtDay(at)} · ${countdown(at, now)}${item.weight ? ` · worth ${item.weight}%` : ''}`} onPress={() => router.push({ pathname: '/planner/edit', params: { id: item.id } })} />
          ))}
        </>
      ) : null}

      {courses.length ? (
        <>
          <SectionTitle>Grades</SectionTitle>
          {courses.map((course) => {
            const g = courseGrade(items, course);
            return (
              <Card key={course}>
                <View style={styles.gradeRow}>
                  <ThemedText type="smallBold" style={{ fontSize: 16 }}>{course}</ThemedText>
                  {g ? <ThemedText type="smallBold" testID={`grade-${course}`} style={{ color: g.pct >= 0.7 ? c.success : g.pct >= 0.5 ? c.warn : c.danger, fontSize: 18 }}>{Math.round(g.pct * 1000) / 10}%</ThemedText> : <Badge tone="accent" text="NO GRADES YET" />}
                </View>
                {g ? <Bar value={g.pct} /> : null}
                <ThemedText type="small" themeColor="textSecondary">{g ? `${g.graded} graded${g.counted ? ` · ${g.counted}% of the course counted so far` : ''}` : 'Add a score to an assignment or exam to track this course.'}</ThemedText>
              </Card>
            );
          })}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  exams: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  exam: { flexGrow: 1, flexBasis: '45%', borderWidth: 1, borderRadius: 20, padding: 14, gap: 4 },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  head: { width: `${100 / 7}%`, textAlign: 'center', paddingVertical: 4 },
  cell: { width: `${100 / 7}%`, alignItems: 'center', paddingVertical: 3, minHeight: 46 },
  dayDot: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  dots: { flexDirection: 'row', gap: 3, height: 6, marginTop: 2 },
  dot: { width: 5, height: 5, borderRadius: 3 },
  gradeRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
