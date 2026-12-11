// "Update ready" + "What's new" banner. Web: checks /version.json on start, every 5 minutes and when the
// tab comes back; tapping shows the notes, then saves progress before reloading. Every device also gets a
// one-time "What's new" banner after it moves to a newer release.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui';
import { CURRENT, type Release, VERSION_INFO, type VersionInfo } from '@/lib/about';
import { useStore } from '@/state/store';

const SEEN_KEY = 'acelab.release.seen';
const WEB = Platform.OS === 'web' && typeof window !== 'undefined';

export function UpdateBanner() {
  const { saveNow, ready } = useStore();
  const insets = useSafeAreaInsets();
  const [remote, setRemote] = useState<VersionInfo | null>(null);
  const [fresh, setFresh] = useState(false); // just moved to CURRENT
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(SEEN_KEY).then((seen) => {
      if (seen && seen !== CURRENT) setFresh(true);
      if (!seen) AsyncStorage.setItem(SEEN_KEY, CURRENT).catch(() => {});
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (!WEB) return;
    let live = true;
    const check = () => fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((v: VersionInfo | null) => { if (live && v?.current && v.current !== CURRENT && Array.isArray(v.releases)) setRemote(v); })
      .catch(() => {});
    check();
    const t = setInterval(check, 5 * 60 * 1000);
    const vis = () => { if (document.visibilityState === 'visible') check(); };
    document.addEventListener('visibilitychange', vis);
    return () => { live = false; clearInterval(t); document.removeEventListener('visibilitychange', vis); };
  }, []);

  const update = Boolean(remote);
  if (!ready || (!update && !fresh)) return null;
  const known = new Set(VERSION_INFO.releases.map((r) => r.id));
  const notes: Release[] = update ? remote!.releases.filter((r) => !known.has(r.id)) : VERSION_INFO.releases.slice(0, 1);

  const close = () => {
    setOpen(false);
    if (!update) { setFresh(false); AsyncStorage.setItem(SEEN_KEY, CURRENT).catch(() => {}); }
  };
  const refresh = async () => {
    setBusy(true);
    try { await saveNow(); } catch {}
    window.location.reload();
  };

  return (
    <>
      <Pressable testID="update-banner" accessibilityRole="button" onPress={() => setOpen(true)}
        style={({ pressed }) => ({ position: 'absolute', left: 16, right: 16, bottom: insets.bottom + 72, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 16, backgroundColor: '#5b3df5', opacity: pressed ? 0.85 : 1, shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 12, elevation: 8 })}>
        <Ionicons name={update ? 'refresh-circle' : 'sparkles'} size={22} color="#fff" />
        <ThemedText type="smallBold" style={{ color: '#fff', flex: 1 }}>{update ? 'Update ready · tap to see what’s new' : 'Ace Lab updated · see what’s new'}</ThemedText>
        <Ionicons name="chevron-forward" size={18} color="#fff" />
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={close}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: 20 }}>
          <View testID="whats-new" style={{ backgroundColor: '#15122e', borderRadius: 20, padding: 20, maxHeight: '80%', borderWidth: 1, borderColor: '#2b2650' }}>
            <ThemedText type="subtitle" style={{ marginBottom: 8 }}>What’s new</ThemedText>
            <ScrollView>
              {notes.map((r) => (
                <View key={r.id} style={{ marginBottom: 12 }}>
                  <ThemedText type="smallBold">{r.title} · {r.label}</ThemedText>
                  {r.items.map((it) => <ThemedText key={it} type="small" style={{ marginTop: 4 }}>• {it}</ThemedText>)}
                </View>
              ))}
            </ScrollView>
            {update ? <ThemedText type="small" themeColor="textSecondary" style={{ marginBottom: 10 }}>Your progress is saved first. Nothing is lost.</ThemedText> : null}
            <View style={{ gap: 8 }}>
              {update ? <Button testID="update-now" title={busy ? 'Saving…' : 'Update now'} icon="refresh" busy={busy} onPress={refresh} /> : null}
              <Button testID="whats-new-close" title={update ? 'Later' : 'Got it'} kind="ghost" onPress={close} />
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}
