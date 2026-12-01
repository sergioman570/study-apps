import { ExternalLink } from '@/components/external-link';
import { ThemedText } from '@/components/themed-text';
import { Card, Screen } from '@/components/ui';
import { PACKS } from '@/content/library';

export default function CreditsScreen() {
  const seen = new Map<string, { title: string; url?: string; licence: string; subjects: Set<string> }>();
  for (const p of PACKS) for (const s of p.sources) {
    const k = s.url ?? s.title;
    const e = seen.get(k) ?? { ...s, subjects: new Set<string>() };
    e.subjects.add(p.subject);
    seen.set(k, e);
  }
  return (
    <Screen>
      <ThemedText themeColor="textSecondary">Study material is original, written for this app. These sources informed it:</ThemedText>
      {[...seen.values()].map((s) => (
        <Card key={s.url ?? s.title}>
          <ThemedText type="smallBold">{s.title}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">{[...s.subjects].join(', ')} · Licence: {s.licence}</ThemedText>
          {s.url ? <ExternalLink href={s.url as `https://${string}`}><ThemedText type="linkPrimary">{s.url}</ThemedText></ExternalLink> : null}
        </Card>
      ))}
    </Screen>
  );
}
