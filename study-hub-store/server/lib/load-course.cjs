// Load a Study Hub course folder (net/linux/win) in a fake browser and dump COURSE.
const vm = require('vm'), fs = require('fs'), path = require('path');
module.exports = function load(root, c) {
  const html = fs.readFileSync(path.join(root, c, 'index.html'), 'utf8');
  const srcs = [...html.matchAll(/<script[^>]*src="([^"]+)"/g)].map((m) => m[1]);
  const stub = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : stub), apply: () => stub, construct: () => stub, set: () => true });
  const w = { addEventListener() {}, removeEventListener() {}, localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, location: { hash: '', search: '', href: '' }, navigator: { userAgent: '' }, matchMedia: () => ({ matches: false, addEventListener() {} }) };
  const ctx = vm.createContext(w);
  w.window = w; w.self = w; w.document = stub; w.console = { log() {}, warn() {}, error() {} }; w.setTimeout = () => 0; w.setInterval = () => 0; w.requestAnimationFrame = () => 0; w.fetch = () => new Promise(() => {});
  const errs = [];
  for (const s of srcs) {
    if (!/data\/|diagrams|ios\.js|term\.js|engine\.js/.test(s)) continue; // content + helpers only
    try { vm.runInContext(fs.readFileSync(path.join(root, c, s), 'utf8'), ctx, { filename: s }); } catch (e) { errs.push(`${s}: ${e.message.slice(0, 80)}`); }
  }
  return { COURSE: w.COURSE, errs, keys: Object.keys(w) };
};
if (require.main === module) {
  const r = module.exports(process.argv[2], process.argv[3]);
  console.log(r.errs); const C = r.COURSE;
  console.log(Object.keys(C), C.units?.length);
  const u = C.units[0]; console.log(Object.keys(u), JSON.stringify(u).slice(0, 600));
}
