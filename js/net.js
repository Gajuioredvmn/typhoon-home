// Peer-to-peer networking (PeerJS / WebRTC). The host phone runs the match; others join with a room code.
const PREFIX = 'typhoonhome-v1-';

function peerOptions() {
  // ?peer=host:port lets us test against a local signalling server
  const q = new URLSearchParams(location.search).get('peer');
  if (!q) return { debug: 1 };
  const [host, port] = q.split(':');
  return { host, port: +port || 9000, path: '/', secure: false, debug: 1 };
}

export function randomCode() { return String(Math.floor(1000 + Math.random() * 9000)); }

// Host: opens a room. onJoin(conn), onData(conn, msg), onLeave(conn)
export function hostRoom(h) {
  return new Promise((resolve, reject) => {
    const tryOpen = (left) => {
      const code = randomCode();
      const peer = new Peer(PREFIX + code, peerOptions());
      let opened = false;
      peer.on('open', () => { opened = true; resolve({ peer, code }); });
      peer.on('connection', conn => {
        conn.on('open', () => h.onJoin(conn));
        conn.on('data', d => h.onData(conn, d));
        conn.on('close', () => h.onLeave(conn));
        conn.on('error', () => h.onLeave(conn));
      });
      peer.on('error', e => {
        if (!opened && e.type === 'unavailable-id' && left > 0) { peer.destroy(); tryOpen(left - 1); }
        else if (!opened) reject(e);
        else console.warn('peer error', e);
      });
    };
    tryOpen(5);
  });
}

// Client: joins a room by code. onData(msg), onClose()
export function joinRoom(code, h) {
  return new Promise((resolve, reject) => {
    const peer = new Peer(undefined, peerOptions());
    const timer = setTimeout(() => reject(new Error('連線逾時：找不到房間 ' + code + '，或網路擋住了手機之間的連線（可改用 Wi-Fi 再試）。')), 15000);
    peer.on('open', () => {
      const conn = peer.connect(PREFIX + code, { reliable: true });
      conn.on('open', () => { clearTimeout(timer); resolve({ peer, conn }); });
      conn.on('data', d => h.onData(d));
      conn.on('close', () => h.onClose());
      conn.on('error', () => h.onClose());
    });
    peer.on('error', e => {
      clearTimeout(timer);
      reject(new Error(e.type === 'peer-unavailable' ? '找不到房間 ' + code + '，請確認房間代碼。' : '連線失敗：' + e.type));
    });
  });
}
