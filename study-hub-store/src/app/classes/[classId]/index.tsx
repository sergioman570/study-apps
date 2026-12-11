import { Stack, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { ThemedText } from '@/components/themed-text';
import { Badge, Bar, Button, Card, Chip, Empty, IconTile, Loading, Screen, SectionTitle } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { api, ApiError, messageFor, type ClassInfo, type LessonRow } from '@/lib/api';
import { useAccount } from '@/state/account';
import { ClassArt } from '@/components/class-art';
import { refreshClasses, toneFor, codeOf, useClasses } from '@/state/classes';
import { countdown, courseGrade, fmtDay, fmtTime, usePlanner } from '@/state/planner';
import { groupLessons, type SectionKey } from '@/state/sections';

export default function ClassScreen() {
  const c = useTheme();
  const { classId } = useLocalSearchParams<{ classId: string }>();
  const { token, account } = useAccount();
  const { classes } = useClasses();
  const row = classes?.find((x) => x.id === classId);
  const [data, setData] = useState<{ class: ClassInfo; lessons: LessonRow[] } | null>(null);
  const [state, setState] = useState<'loading' | 'ok' | 'not-enrolled' | 'error'>('loading');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const { items: plan } = usePlanner();
  const [now] = useState(() => Date.now());
  const [open, setOpen] = useState<Partial<Record<SectionKey, boolean>>>({});
  const groups = useMemo(() => groupLessons(data?.lessons ?? []), [data]);

  const load = useCallback(async () => {
    if (!token || !classId) return;
    try {
      const r = await api.classDetail(token, classId);
      setData(r); setState('ok');
    } catch (e) {
      if (e instanceof ApiError && e.code === 'not-enrolled') setState('not-enrolled');
      else { setState('error'); setMsg(messageFor(e)); }
    }
  }, [token, classId]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const add = async () => {
    if (!token || !classId) return;
    setBusy(true);
    try { await api.enroll(token, classId); await refreshClasses(); await load(); } catch (e) { setMsg(messageFor(e)); }
    setBusy(false);
  };
  const leave = async () => {
    if (!token || !classId) return;
    setBusy(true);
    try { await api.leave(token, classId); await refreshClasses(); setState('not-enrolled'); setData(null); } catch (e) { setMsg(messageFor(e)); }
    setBusy(false);
  };
  const setAccess = async (access: 'public' | 'code' | 'draft', newCode?: boolean) => {
    if (!token || !classId) return;
    setBusy(true);
    try { await api.classAccess(token, classId, access, newCode); await refreshClasses(); await load(); } catch (e) { setMsg(messageFor(e)); }
    setBusy(false);
  };

  if (!account) return <Screen><Empty icon="lock-closed" title="Sign in to open classes"><Button title="Sign in" onPress={() => router.push('/account')} /></Empty></Screen>;
  const info = data?.class ?? row;
  const done = data ? data.lessons.filter((l) => l.done).length : 0;
  const total = data?.lessons.length ?? row?.lessonCount ?? 0;

  return (
    <Screen>
      <Stack.Screen options={{ title: info?.subject || '' }} />
      {info ? (
        <ClassArt code={codeOf(info)} icon={info.icon || 'book'} tone={toneFor(info)}>
        <View style={styles.head}>
            <IconTile icon={(info.icon || 'book') as never} tone={toneFor(info)} size={64} />
            <View style={{ flex: 1, gap: 4 }}>
              {codeOf(info) ? <ThemedText type="smallBold" testID="class-code" style={{ fontSize: 13, letterSpacing: 1.6, color: c.accent2 }}>{codeOf(info)}</ThemedText> : null}
              <ThemedText type="subtitle" style={{ fontSize: 22, lineHeight: 28 }} testID="class-title">{info.title}</ThemedText>
              {info.summary ? <ThemedText type="small" themeColor="textSecondary">{info.summary}</ThemedText> : null}
              <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                {info.status === 'DRAFT' ? <Badge text="DRAFT · NOT QA-CLEARED" /> : null}
                {info.visibility === 'private' ? <Badge tone="accent" text={info.access === 'personal' && !info.mine ? 'PRIVATE' : 'ONLY YOU'} /> : null}
                {info.access === 'code' ? <Badge tone="accent" text="JOIN-CODE CLASS" /> : null}
              </View>
            </View>
          </View>
        </ClassArt>
      ) : null}

      {state === 'loading' ? <Loading /> : state === 'error' ? (
        <Empty icon="alert-circle" title="Couldn’t open this class" sub={msg}><Button title="Try again" onPress={load} /></Empty>
      ) : state === 'not-enrolled' ? (
        <Card accent>
          <ThemedText>{row ? `${row.lessonCount} lessons${row.itemCount ? ` · ${row.itemCount} questions and cards` : ''}.` : 'Add this class to start.'}</ThemedText>
          <Button testID="enroll" title="Add class" icon="add" onPress={add} busy={busy} />
        </Card>
      ) : data ? (
        <>
          <Card>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <ThemedText type="smallBold">{done} of {total} lessons done</ThemedText>
              <ThemedText type="smallBold" style={{ color: c.accent2 }}>{total ? Math.round((done / total) * 100) : 0}%</ThemedText>
            </View>
            <Bar value={total ? done / total : 0} />
            {data.lessons.length ? (
              <Button testID="continue" icon="play" title={done ? 'Continue' : 'Start'} onPress={() => router.push(`/lesson/${(data.lessons.find((l) => !l.done) ?? data.lessons[0]).id}`)} />
            ) : null}
          </Card>

          {(() => {
            const code = codeOf(data.class);
            const mine = code ? (plan ?? []).filter((p) => p.course === code && p.kind !== 'class') : [];
            if (!code || !mine.length) return null;
            const g = courseGrade(mine, code);
            const graded = mine.filter((p) => p.score !== null && p.outOf).sort((a, b) => b.at - a.at);
            const next = mine.filter((p) => !p.done && (p.endAt ?? p.at) >= now).sort((a, b) => a.at - b.at).slice(0, 4);
            return (
              <Card>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <ThemedText type="smallBold">Your marks in {code}</ThemedText>
                  {g ? <ThemedText testID="class-grade" type="subtitle" style={{ fontSize: 22, color: g.pct >= 0.7 ? c.success : g.pct >= 0.5 ? c.warn : c.danger }}>{Math.round(g.pct * 100)}%</ThemedText> : null}
                </View>
                {g ? <ThemedText type="small" themeColor="textSecondary">{g.graded} graded{g.counted ? ` · ${Math.round(g.counted * 10) / 10}% of the course counted so far` : ''}</ThemedText> : null}
                {graded.slice(0, 3).map((p) => (
                  <View key={p.id} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                    <ThemedText type="small" numberOfLines={1} style={{ flex: 1 }}>{p.title}</ThemedText>
                    <ThemedText type="smallBold" style={{ color: c.accent2 }}>{Math.round((p.score! / p.outOf!) * 100)}%</ThemedText>
                  </View>
                ))}
                {next.length ? <ThemedText type="smallBold" style={{ marginTop: 6 }}>Coming up</ThemedText> : null}
                {next.map((p) => (
                  <View key={p.id} testID={`class-due-${p.id}`} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                    <ThemedText type="small" numberOfLines={1} style={{ flex: 1, color: p.kind === 'exam' ? c.danger : undefined }}>{p.kind === 'exam' ? '⏰ ' : ''}{p.title}</ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">{fmtDay(p.at)} {fmtTime(p.at)} · {countdown(p.at, now)}</ThemedText>
                  </View>
                ))}
                <Button kind="ghost" icon="calendar" title="Open Plan" onPress={() => router.push('/plan')} />
              </Card>
            );
          })()}

          {data.class.mine ? (
            <Button testID="add-lesson" kind="secondary" icon="add-circle" title="Add a lesson, cards or questions" onPress={() => router.push(`/classes/${classId}/add`)} />
          ) : null}

          {account.role === 'owner' && data.class.visibility === 'shared' ? (
            <Card>
              <ThemedText type="smallBold">Owner: who can see this class</ThemedText>
              <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                <Chip testID="access-public" label="Everyone" on={data.class.access === 'public'} onPress={() => setAccess('public')} />
                <Chip testID="access-code" label="Join code" on={data.class.access === 'code'} onPress={() => setAccess('code')} />
                <Chip testID="access-draft" label="Draft (staff only)" on={data.class.access === 'draft'} onPress={() => setAccess('draft')} />
              </View>
              {data.class.access === 'code' && data.class.joinCode ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <ThemedText type="small" themeColor="textSecondary">Code:</ThemedText>
                  <ThemedText testID="join-code-value" type="smallBold" style={{ fontSize: 22, letterSpacing: 4, color: c.accent2 }}>{data.class.joinCode}</ThemedText>
                  <Chip label="New code" onPress={() => setAccess('code', true)} />
                </View>
              ) : null}
            </Card>
          ) : null}

          <SectionTitle>Lessons</SectionTitle>
          {data.lessons.length === 0 ? <Empty icon="document-text" title="No lessons yet" sub={data.class.mine ? 'Add your first lesson above.' : undefined} /> : null}
          {groups.map((g, gi) => {
            const isOpen = open[g.key] ?? (groups.length <= 2 || gi < 2);
            const gDone = g.lessons.filter((l) => l.done).length;
            return (
              <View key={g.key} style={{ gap: 8 }}>
                <Pressable testID={`section-${g.key}`} accessibilityRole="button" accessibilityState={{ expanded: isOpen }} onPress={() => setOpen((o) => ({ ...o, [g.key]: !isOpen }))}
                  style={[styles.section, { backgroundColor: c.backgroundElement, borderColor: c.border }]}>
                  <Ionicons name={g.icon as never} size={20} color={c.accent2} />
                  <View style={{ flex: 1 }}>
                    <ThemedText type="smallBold">{g.title}</ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">{g.lessons.length} lesson{g.lessons.length === 1 ? '' : 's'} · {gDone} done</ThemedText>
                  </View>
                  <Ionicons name={isOpen ? 'chevron-up' : 'chevron-down'} size={18} color={c.textSecondary} />
                </Pressable>
                {isOpen ? g.lessons.map((l, i) => (
                  <Pressable key={l.id} testID={`lesson-${l.id}`} accessibilityRole="link" onPress={() => router.push(`/lesson/${l.id}`)}
                    style={({ pressed }) => [styles.lesson, { backgroundColor: c.backgroundElement, borderColor: l.done ? c.success + '66' : c.border }, pressed && { opacity: 0.75 }]}>
                    <View style={[styles.num, { backgroundColor: l.done ? c.success : c.accentSoft }]}>
                      {l.done ? <Ionicons name="checkmark" size={18} color="#04140d" /> : <ThemedText type="smallBold" style={{ color: c.accent2 }}>{i + 1}</ThemedText>}
                    </View>
                    <View style={{ flex: 1 }}>
                      <ThemedText type="smallBold" numberOfLines={2}>{l.title}</ThemedText>
                      {l.itemCount ? <ThemedText type="small" themeColor="textSecondary">{l.itemCount} questions & cards</ThemedText> : null}
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={c.textSecondary} />
                  </Pressable>
                )) : null}
              </View>
            );
          })}
          {data.class.access !== 'personal' || !data.class.mine ? (
            <Button testID="leave" kind="ghost" title="Remove from my classes" onPress={leave} disabled={busy} />
          ) : null}
        </>
      ) : null}
      {msg && state === 'ok' ? <ThemedText type="small" style={{ color: c.danger }}>{msg}</ThemedText> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', gap: 14, alignItems: 'center', paddingVertical: 4 },
  lesson: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 16, padding: 12, minHeight: 60 },
  section: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 16, padding: 14, marginTop: 4 },
  num: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
});
