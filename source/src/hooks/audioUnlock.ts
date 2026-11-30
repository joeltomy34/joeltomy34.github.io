/**
 * iPhone audio unlock.
 *
 * Safari only lets web audio start inside a tap, and the ring/silent switch
 * mutes Web Audio unless the page's audio session is set to "playback".
 * The swarm build starts after the opening, often with no tap of its own,
 * so we unlock one shared AudioContext on the visitor's first tap
 * (▶ PLAY or picking a profile) and the swarm engine reuses it.
 */

// 0.1 s of silence as a WAV, used to flip older iOS into the playback category.
function silentWav(): string {
  const rate = 8000;
  const n = 800;
  const buf = new ArrayBuffer(44 + n);
  const v = new DataView(buf);
  const s = (o: number, t: string) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  s(0, 'RIFF'); v.setUint32(4, 36 + n, true); s(8, 'WAVE');
  s(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true);
  s(36, 'data'); v.setUint32(40, n, true);
  for (let i = 0; i < n; i++) v.setUint8(44 + i, 128);
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
}

type W = Window & { __swarmAudioCtx?: AudioContext; webkitAudioContext?: typeof AudioContext };

export function installAudioUnlock() {
  const w = window as W;
  const nav = navigator as Navigator & { audioSession?: { type: string } };
  let done = false;

  const unlock = () => {
    // iOS 16.4+: play through the silent switch, like a video would
    try {
      if (nav.audioSession) nav.audioSession.type = 'playback';
    } catch { /* not supported */ }

    const Ctx = window.AudioContext || w.webkitAudioContext;
    if (!Ctx) return;
    if (!w.__swarmAudioCtx || w.__swarmAudioCtx.state === 'closed') {
      try {
        w.__swarmAudioCtx = new Ctx({ latencyHint: 'interactive' });
      } catch { return; }
    }
    const ctx = w.__swarmAudioCtx;
    ctx.resume?.().catch(() => {});
    // a one-sample sound started inside the tap is what actually unlocks iOS
    const b = ctx.createBufferSource();
    b.buffer = ctx.createBuffer(1, 1, 22050);
    b.connect(ctx.destination);
    b.start(0);

    if (!done) {
      done = true;
      // older iOS: a playing <audio> element moves the page to the playback category
      if (!nav.audioSession) {
        const a = new Audio(silentWav());
        a.setAttribute('playsinline', '');
        a.play().catch(() => {});
      }
    }
    if (ctx.state === 'running') remove();
  };

  // touchend/click count as a user gesture on iOS; pointerdown from a finger does not
  const evs = ['touchend', 'click', 'keydown'] as const;
  const remove = () => evs.forEach((e) => window.removeEventListener(e, unlock, true));
  evs.forEach((e) => window.addEventListener(e, unlock, true));

  // Safari suspends audio when the tab is backgrounded; wake it on return
  document.addEventListener('visibilitychange', () => {
    const ctx = w.__swarmAudioCtx;
    if (document.visibilityState === 'visible' && ctx && ctx.state !== 'running') {
      evs.forEach((e) => window.addEventListener(e, unlock, true));
    }
  });
}
