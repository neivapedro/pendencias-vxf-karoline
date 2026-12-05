// Notificações no celular (Web Push).
import { CONFIG, DEMO } from './config.js';
import { state, sb } from './store.js';

export const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
export const pushPermission = () => ('Notification' in window ? Notification.permission : 'unsupported');

const b64ToU8 = (b64) => {
  const pad = '='.repeat((4 - b64.length % 4) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...raw].map(c => c.charCodeAt(0)));
};

export async function enablePush() {
  if (isIOS() && !isStandalone()) return { ok: false, msg: 'No iPhone, primeiro adicione o app à Tela de Início (Compartilhar › Adicionar à Tela de Início) e abra por lá.' };
  if (!pushSupported()) return { ok: false, msg: 'Este navegador não aceita notificações.' };
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return { ok: false, msg: 'Permissão negada. Libere nas configurações do celular.' };
  const reg = await navigator.serviceWorker.ready;
  if (DEMO || !CONFIG.VAPID_PUBLIC_KEY) {
    await reg.showNotification(CONFIG.APP_NAME, { body: 'Notificações ativadas neste aparelho ✅', icon: './icons/icon-192.png', badge: './icons/icon-192.png' });
    return { ok: true, msg: DEMO ? 'Ativado (modo demonstração: aviso de teste enviado).' : 'Ativado. Falta configurar a chave VAPID para receber avisos do servidor.' };
  }
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToU8(CONFIG.VAPID_PUBLIC_KEY) });
  const json = sub.toJSON();
  const { error } = await sb.from('gp_push_subscriptions').upsert({ user_id: state.me.id, endpoint: json.endpoint, p256dh: json.keys.p256dh, auth: json.keys.auth, user_agent: navigator.userAgent.slice(0, 200) }, { onConflict: 'endpoint' });
  if (error) return { ok: false, msg: 'Não foi possível salvar a inscrição: ' + error.message };
  return { ok: true, msg: 'Notificações ativadas neste aparelho.' };
}
