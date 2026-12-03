// Spreads multiple-choice correct answers across A–D (Grizz standing gate, Dec 2 2026).
// Moves only the correct option to a target slot and keeps the wrong ones in their order,
// so question text and answer are untouched. Deterministic: same input, same output.

export function mcItems(pack) {
  return [
    ...(pack.topics ?? []).flatMap((t) => t.items ?? []),
    ...(pack.extras?.exam?.mc ?? []),
  ].filter((i) => i.type === 'mc' && Array.isArray(i.options));
}

export function answerSpread(pack) {
  const counts = [0, 0, 0, 0, 0, 0];
  const items = mcItems(pack);
  for (const i of items) if (i.answer >= 0) counts[i.answer]++;
  const max = Math.max(...counts);
  return { total: items.length, counts: counts.slice(0, 4), maxShare: items.length ? max / items.length : 0 };
}

export function balanceAnswers(pack) {
  let k = 0;
  for (const i of mcItems(pack)) {
    if (!(i.answer >= 0 && i.answer < i.options.length)) continue;
    const target = (k++ * 3 + 1) % i.options.length; // walks B, D, A, C ... for 4 options
    const correct = i.options[i.answer];
    const rest = i.options.filter((_, j) => j !== i.answer);
    rest.splice(target, 0, correct);
    i.options = rest;
    i.answer = target;
  }
  return pack;
}
