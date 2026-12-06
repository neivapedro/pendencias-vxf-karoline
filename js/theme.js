// Temas: cada pessoa escolhe o modo (automático, escuro, claro) e a cor do app.
// A escolha fica neste aparelho (abre já com a cor certa) e no perfil (vai para os outros aparelhos dela).
// As cores dos status (concluído, produção, etc.) não mudam com o tema.

// accent = cor principal; base = fundo/cartões: 'warm' (bege/marrom), 'neutral' (cinza/grafite), 'tint' (levemente tingido pela cor)
export const PALETTES = [
  { group: 'Marrons', items: [
    { id: 'marrom', name: 'Marrom', accent: '#C8864B', base: 'warm' },
    { id: 'cafe', name: 'Café', accent: '#8B5A2B', base: 'warm' },
    { id: 'caramelo', name: 'Caramelo', accent: '#D4A056', base: 'warm' },
    { id: 'terracota', name: 'Terracota', accent: '#C0613B', base: 'warm' },
  ] },
  { group: 'Laranjas', items: [
    { id: 'vxf', name: 'Laranja VXF', accent: '#FF6200', base: 'neutral' },
    { id: 'tangerina', name: 'Tangerina', accent: '#FF8A3D', base: 'neutral' },
    { id: 'damasco', name: 'Damasco', accent: '#FFAD6B', base: 'tint' },
  ] },
  { group: 'Pastel', items: [
    { id: 'pessego', name: 'Pêssego', accent: '#F4A98A', base: 'tint' },
    { id: 'rosa', name: 'Rosa', accent: '#EFA3BD', base: 'tint' },
    { id: 'lavanda', name: 'Lavanda', accent: '#B6A3E8', base: 'tint' },
    { id: 'menta', name: 'Menta', accent: '#8ED1B5', base: 'tint' },
    { id: 'ceu', name: 'Céu', accent: '#9CC6EE', base: 'tint' },
  ] },
  { group: 'Intensas', items: [
    { id: 'vermelho', name: 'Vermelho', accent: '#E03A3A', base: 'neutral' },
    { id: 'magenta', name: 'Magenta', accent: '#D6338A', base: 'neutral' },
    { id: 'roxo', name: 'Roxo', accent: '#7C4DFF', base: 'neutral' },
    { id: 'azul', name: 'Azul', accent: '#2F6FED', base: 'neutral' },
    { id: 'turquesa', name: 'Turquesa', accent: '#0FA3A3', base: 'neutral' },
    { id: 'verde', name: 'Verde', accent: '#1FA055', base: 'neutral' },
    { id: 'grafite', name: 'Grafite', accent: '#5A5F6B', base: 'neutral' },
  ] },
];
export const ALL_PALETTES = PALETTES.flatMap(g => g.items);
export const DEFAULT_PALETTE = 'marrom';
const K_MODE = 'gp-theme', K_COLOR = 'gp-color';

/* ---------- cores ---------- */
const hex2rgb = (h) => h.replace('#', '').match(/\w\w/g).map(x => parseInt(x, 16));
const rgb2hex = (r) => '#' + r.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('').toUpperCase();
const mix = (a, b, t) => { const x = hex2rgb(a), y = hex2rgb(b); return rgb2hex(x.map((v, i) => v + (y[i] - v) * t)); };
function hsl2hex(h, s, l) {
  s /= 100; l /= 100;
  const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return rgb2hex([f(0) * 255, f(8) * 255, f(4) * 255]);
}
function hue(hex) {
  const [r, g, b] = hex2rgb(hex).map(v => v / 255); const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  if (!d) return 0;
  const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
}
const lum = (hex) => { const c = hex2rgb(hex).map(v => v / 255).map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
export const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
// escurece (ou clareia) a cor até ficar legível sobre os fundos
function readable(color, backs, towards, min = 4.6) {
  let c = color;
  for (let t = 0; t <= 1.0001; t += 0.04) { c = mix(color, towards, t); if (backs.every(b => contrast(c, b) >= min)) return c; }
  return c;
}

/* ---------- fundos ---------- */
const WARM = {
  dark: { bg: '#1C1714', 'bg-2': '#231C18', card: '#2A221D', 'card-2': '#332A24', line: '#3D3229', text: '#F5EDE3', muted: '#B3A497', faint: '#A39383' },
  light: { bg: '#FAF7F2', 'bg-2': '#F3EDE4', card: '#FFFFFF', 'card-2': '#F7F1EA', line: '#E8DFD4', text: '#2A1F18', muted: '#6F6155', faint: '#76675A' },
};
function bases(p, dark) {
  if (p.base === 'warm') return { ...WARM[dark ? 'dark' : 'light'] };
  const h = hue(p.accent), s = p.base === 'tint' ? 1 : 0; // tingido: um pouco da cor no fundo
  if (dark) return {
    bg: hsl2hex(h, 8 * s + 4, 8), 'bg-2': hsl2hex(h, 8 * s + 4, 10.5), card: hsl2hex(h, 8 * s + 4, 13), 'card-2': hsl2hex(h, 8 * s + 4, 16),
    line: hsl2hex(h, 7 * s + 4, 21), text: hsl2hex(h, 10 * s + 6, 95), muted: hsl2hex(h, 8 * s + 5, 72), faint: hsl2hex(h, 6 * s + 5, 64),
  };
  return {
    bg: hsl2hex(h, 30 * s + 8, 97.5), 'bg-2': hsl2hex(h, 26 * s + 8, 94.5), card: '#FFFFFF', 'card-2': hsl2hex(h, 30 * s + 8, 96.5),
    line: hsl2hex(h, 18 * s + 8, 89), text: hsl2hex(h, 12 * s + 10, 12), muted: hsl2hex(h, 8 * s + 6, 38), faint: hsl2hex(h, 7 * s + 5, 41),
  };
}

// Todas as variáveis de cor do tema
export function themeVars(id, dark) {
  const p = ALL_PALETTES.find(x => x.id === id) || ALL_PALETTES[0];
  const v = bases(p, dark);
  // cor principal: no escuro, cores muito fechadas ficam um pouco mais claras para aparecer
  let accent = p.accent;
  if (dark && contrast(accent, v.card) < 3) accent = readable(accent, [v.card], '#FFFFFF', 3.2);
  // texto sobre a cor principal (botões): branco ou quase preto, o que tiver mais contraste;
  // se ainda faltar um pouco, a cor do botão é ajustada de leve até o texto ficar legível
  const ink = contrast('#FFFFFF', accent) >= contrast('#16110E', accent) ? '#FFFFFF' : '#16110E';
  if (contrast(ink, accent) < 4.6) accent = readable(accent, [ink], ink === '#FFFFFF' ? '#000000' : '#FFFFFF', 4.6);
  v.accent = accent;
  v['accent-2'] = dark ? mix(accent, '#FFFFFF', 0.2) : mix(accent, '#000000', 0.18);
  v['accent-ink'] = ink;
  // a cor principal usada como texto (links, abas ativas) precisa ser legível sobre o fundo
  v['accent-text'] = readable(accent, [v.bg, v.card, v['bg-2'], v['card-2']], dark ? '#FFFFFF' : '#000000');
  return v;
}

export const getMode = () => localStorage.getItem(K_MODE) || 'auto';
export const getColor = () => localStorage.getItem(K_COLOR) || DEFAULT_PALETTE;
export const isDark = (mode = getMode()) => mode === 'dark' || (mode === 'auto' && !window.matchMedia('(prefers-color-scheme: light)').matches);

export function applyTheme() {
  const dark = isDark();
  const root = document.documentElement;
  root.dataset.theme = dark ? 'dark' : 'light';
  const v = themeVars(getColor(), dark);
  for (const [k, val] of Object.entries(v)) root.style.setProperty('--' + k, val);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', v.bg);
  // guardado para a próxima abertura já começar com a cor certa (ver index.html)
  try { localStorage.setItem('gp-theme-vars', JSON.stringify({ dark, v })); } catch {}
}
// Guarda neste aparelho; quem chama também salva no perfil para os outros aparelhos
export function setTheme({ mode, color }) {
  if (mode) localStorage.setItem(K_MODE, mode);
  if (color) localStorage.setItem(K_COLOR, color);
  applyTheme();
}
// Ao entrar: o perfil manda (a pessoa mudou em outro aparelho)
export function syncFromProfile(prefs) {
  const m = prefs?.theme_mode, c = prefs?.theme_color;
  let changed = false;
  if (m && ['auto', 'dark', 'light'].includes(m) && m !== getMode()) { localStorage.setItem(K_MODE, m); changed = true; }
  if (c && ALL_PALETTES.some(p => p.id === c) && c !== getColor()) { localStorage.setItem(K_COLOR, c); changed = true; }
  if (changed) applyTheme();
  return changed;
}
