import type { DataConnection, Peer } from 'peerjs';

export interface RaceSetup {
  car: number;
  paint?: string;
  track: number;
}

export interface RaceState {
  distance: number;
  offset: number;
  speed: number;
  yaw: number;
  steer: number;
  brake: boolean;
  drift: boolean;
  finish?: number;
}

interface RaceEvents {
  change: () => void;
  prepare: () => Promise<void>;
  start: (countdownSeconds: number) => void;
  state: (state: RaceState) => void;
  error: (text: string) => void;
}

type Packet =
  | { kind: 'hello'; setup: RaceSetup }
  | { kind: 'prepare' | 'loaded' | 'pulse' | 'leave' }
  | { kind: 'ping' | 'pong' | 'go'; value: number }
  | { kind: 'state'; value: RaceState };

const prefix = 'afterglow-r1-';
const rtcConfig: RTCConfiguration = {
  iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }],
};
const lost = '對手已離開或連線中斷。';
const timeout = '無法連上對手，請確認雙方的網路允許 WebRTC 直連。';

function roomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from(crypto.getRandomValues(new Uint8Array(6)), (n) => chars[n % 32]).join('');
}

function validSetup(data: RaceSetup) {
  return (
    data &&
    [data.car, data.track].every((n) => Number.isInteger(n) && n >= 0 && n < 6) &&
    (data.paint === undefined || (typeof data.paint === 'string' && /^#[\da-f]{6}$/i.test(data.paint)))
  );
}

function validState(s: RaceState) {
  return (
    s &&
    [s.distance, s.offset, s.speed, s.yaw, s.steer].every(Number.isFinite) &&
    Math.abs(s.distance) <= 100_000 &&
    Math.abs(s.offset) <= 20 &&
    Math.abs(s.speed) <= 500 &&
    Math.abs(s.yaw) < 1_000 &&
    Math.abs(s.steer) < 100 &&
    typeof s.brake === 'boolean' &&
    typeof s.drift === 'boolean' &&
    (s.finish === undefined || (Number.isFinite(s.finish) && s.finish >= 0))
  );
}

// 僅交換賽車狀態，避免本機的車輛設定或其他欄位被連線資料覆寫。
function snapshot(state: RaceState): RaceState {
  const { distance, offset, speed, yaw, steer, brake, drift, finish } = state;
  return { distance, offset, speed, yaw, steer, brake, drift, finish };
}

// 手動交換只接受遊戲的資料通道，不開啟攝影機或麥克風。
function decodeSignal(signal: string, type: 'offer' | 'answer'): RTCSessionDescriptionInit {
  const code = signal.replace(/\s/g, '');
  const tag = type === 'offer' ? 'TA1.O.' : 'TA1.A.';
  if (!code.startsWith(tag) || code.length > 32_768) throw new Error('Invalid code');
  const sdp = atob(code.slice(tag.length));
  if (!/^m=application /m.test(sdp) || /^m=(?!application )/m.test(sdp)) throw new Error('Invalid SDP');
  return { type, sdp };
}

function gatherCandidates(pc: RTCPeerConnection) {
  if (pc.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise<void>((resolve) => {
    const finish = () => {
      clearTimeout(timer);
      pc.removeEventListener('icegatheringstatechange', changed);
      resolve();
    };
    const changed = () => {
      if (pc.iceGatheringState === 'complete') finish();
    };
    // STUN 無回應時仍可使用同一區域網路中的位址。
    const timer = setTimeout(finish, 4800);
    pc.addEventListener('icegatheringstatechange', changed);
  });
}

/** 一場比賽共用同一條可靠、有序的 WebRTC 通道。短碼服務只處理初始配對。 */
export class RaceLink {
  code = '';
  signal = '';
  status = '';
  isHost = false;
  remote: RaceSetup | null = null;
  get ready() {
    return this.phase === 'ready';
  }

  private phase: 'off' | 'connecting' | 'ready' | 'loading' | 'sync' | 'race' = 'off';
  private session = 0;
  private peer?: Peer;
  private pc?: RTCPeerConnection;
  private writer?: (packet: Packet) => void | Promise<void>;
  private timer?: ReturnType<typeof setTimeout>;
  private heartbeat?: ReturnType<typeof setInterval>;
  private seenAt = 0;
  private lastSent = -Infinity;
  private finished = false;
  private localLoaded = false;
  private remoteLoaded = false;
  private probes = 0;
  private sentAt = 0;
  private latency = Infinity;

  constructor(
    private readonly local: RaceSetup,
    private readonly events: RaceEvents,
  ) {}

  host() {
    return this.cloud(true);
  }
  join(code: string) {
    return this.cloud(false, code.trim().toUpperCase());
  }
  offer() {
    return this.manual();
  }
  answer(offer: string) {
    return this.manual(offer);
  }

  async accept(answer: string) {
    const pc = this.pc;
    if (!pc || !this.isHost || pc.signalingState !== 'have-local-offer') return;
    try {
      await pc.setRemoteDescription(decodeSignal(answer, 'answer'));
      if (pc !== this.pc || this.writer) return;
      this.deadline(20, timeout);
      this.show('正在連接對手…');
    } catch {
      if (pc === this.pc) {
        this.show('回覆碼無效，請重新貼上完整內容。');
        this.events.error(this.status);
      }
    }
  }

  begin() {
    if (!this.ready || !this.isHost) return;
    this.write({ kind: 'prepare' });
    void this.prepare();
  }

  send(state: RaceState) {
    if (this.phase !== 'race' || this.finished) return;
    const now = performance.now();
    this.finished = !!state.finish && state.finish > 0;
    // 以約 20 Hz 傳送，過終點的最後一筆資料立即送出。
    if (!this.finished && now - this.lastSent < 48) return;
    this.lastSent = now;
    this.write({ kind: 'state', value: snapshot(state) });
  }

  close() {
    ++this.session;
    this.phase = 'off';
    clearTimeout(this.timer);
    clearInterval(this.heartbeat);
    const writer = this.writer;
    this.writer = undefined;
    if (writer) {
      try {
        void writer({ kind: 'leave' })?.catch(() => {});
      } catch {
        /* 通道可能已中斷 */
      }
    }
    this.peer?.destroy();
    this.pc?.close();
    this.pc = this.peer = undefined;
    this.remote = null;
    this.signal = this.code = this.status = '';
    this.localLoaded = this.remoteLoaded = this.finished = false;
    this.lastSent = -Infinity;
    this.latency = Infinity;
    this.probes = 0;
  }

  private reset(host: boolean, status: string) {
    this.close();
    this.phase = 'connecting';
    this.isHost = host;
    this.show(status);
    return this.session;
  }

  private show(text: string) {
    this.status = text;
    this.events.change();
  }

  private fail(text: string) {
    this.close();
    this.show(text);
    this.events.error(text);
  }

  private deadline(seconds: number, text: string) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.fail(text), seconds * 1000);
  }

  private async cloud(host: boolean, code = roomCode()) {
    const id = this.reset(host, '正在連接配對服務…');
    if (!/^[A-HJ-NP-Z2-9]{6}$/.test(code)) return this.fail('請輸入正確的 6 位房間碼。');
    const unavailable = '配對服務無回應，可改用手動連線。';
    this.deadline(15, unavailable);
    try {
      const { Peer } = await import('peerjs');
      if (this.session !== id) return;
      const peer = (this.peer = new Peer(prefix + (host ? code : roomCode() + roomCode()), {
        secure: true,
        config: rtcConfig,
      }));
      let occupied = false;
      const connect = (conn: DataConnection) => {
        if (this.session !== id || occupied || conn.label !== prefix) {
          conn.close();
          return;
        }
        occupied = true;
        this.deadline(20, timeout);
        this.show('正在連接對手…');
        conn.on('data', (data) => {
          if (this.session === id) this.receive(data);
        });
        conn.on('open', () => {
          if (this.session !== id) return;
          this.connected((packet) => conn.send(packet));
          if (this.session === id) peer.disconnect();
        });
        const ended = () => {
          if (this.session === id) this.fail(this.writer ? lost : timeout);
        };
        conn.on('close', ended);
        conn.on('error', ended);
      };
      peer.on('open', () => {
        if (this.session !== id) return;
        this.code = code;
        if (host) {
          clearTimeout(this.timer);
          this.show('房間已建立，等待對手加入。');
        } else {
          connect(peer.connect(prefix + code, { label: prefix, reliable: true, serialization: 'json' }));
        }
      });
      peer.on('connection', (conn) => (host ? connect(conn) : conn.close()));
      peer.on('error', (error) => {
        if (this.session !== id || this.writer) return;
        if (error.type === 'peer-unavailable') this.fail('找不到房間，請確認房間碼及房主是否在線。');
        else if (error.type === 'unavailable-id') this.fail('房間碼已有人使用，請重新建立。');
        else this.fail(occupied ? timeout : unavailable);
      });
      peer.on('disconnected', () => {
        if (this.session === id && !this.writer) this.fail(unavailable);
      });
    } catch {
      if (this.session === id) this.fail(unavailable);
    }
  }

  private async manual(offer?: string) {
    const host = offer === undefined;
    const id = this.reset(host, '正在產生連線碼…');
    try {
      const pc = (this.pc = new RTCPeerConnection(rtcConfig));
      const ended = () => {
        if (this.session === id) this.fail(this.writer ? lost : timeout);
      };
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed') ended();
      };
      const attach = (channel: RTCDataChannel) => {
        if (channel.label !== prefix || this.session !== id) return channel.close();
        channel.onclose = channel.onerror = ended;
        channel.onopen = () => {
          if (this.session === id) this.connected((packet) => channel.send(JSON.stringify(packet)));
        };
        channel.onmessage = (event) => {
          if (this.session !== id || typeof event.data !== 'string' || event.data.length > 2048) return;
          let packet: unknown;
          try {
            packet = JSON.parse(event.data);
          } catch {
            return;
          }
          this.receive(packet);
        };
      };
      if (host) {
        attach(pc.createDataChannel(prefix));
      } else {
        pc.ondatachannel = (e) => attach(e.channel);
        await pc.setRemoteDescription(decodeSignal(offer, 'offer'));
      }
      await pc.setLocalDescription(await (host ? pc.createOffer() : pc.createAnswer()));
      await gatherCandidates(pc);
      if (this.session !== id) return;
      const sdp = pc.localDescription?.sdp;
      if (!sdp || !sdp.includes('a=candidate:')) return this.fail(timeout);
      this.signal = (host ? 'TA1.O.' : 'TA1.A.') + btoa(sdp);
      this.deadline(180, '手動連線逾時，請重新交換連線碼。');
      this.show(host ? '將邀請碼傳給對手，再貼上回覆碼。' : '將回覆碼傳給房主，等待連線。');
    } catch {
      if (this.session === id) this.fail(host ? timeout : '請確認邀請碼完整，且瀏覽器支援 WebRTC。');
    }
  }

  private connected(writer: NonNullable<RaceLink['writer']>) {
    this.writer = writer;
    this.signal = '';
    this.seenAt = performance.now();
    this.deadline(12, timeout);
    this.heartbeat = setInterval(() => {
      if (performance.now() - this.seenAt > 18_000) this.fail(lost);
      else this.write({ kind: 'pulse' });
    }, 2000);
    const { car, paint, track } = this.local;
    this.write({ kind: 'hello', setup: { car, paint, track } });
  }

  private write(packet: Packet) {
    const id = this.session;
    try {
      void this.writer?.(packet)?.catch(() => {
        if (id === this.session) this.fail(lost);
      });
    } catch {
      if (id === this.session) this.fail(lost);
    }
  }

  private receive(data: unknown) {
    if (!this.writer || !data || typeof data !== 'object') return;
    const packet = data as Packet;
    this.seenAt = performance.now();
    switch (packet.kind) {
      case 'leave':
        return this.fail(lost);
      case 'hello': {
        if (this.phase !== 'connecting') return;
        if (!validSetup(packet.setup)) return this.fail('雙方遊戲版本或車輛資料不相容。');
        const { car, paint, track } = packet.setup;
        this.remote = { car, paint, track };
        clearTimeout(this.timer);
        this.phase = 'ready';
        this.show(this.isHost ? '對手已加入，可以開始比賽。' : '已加入房間，等待房主開始。');
        break;
      }
      case 'prepare':
        if (!this.isHost) void this.prepare();
        break;
      case 'loaded':
        if (this.phase === 'loading' && this.isHost) {
          this.remoteLoaded = true;
          this.synchronize();
        }
        break;
      case 'ping':
        if (!this.isHost && this.phase === 'sync' && Number.isFinite(packet.value)) {
          this.write({ kind: 'pong', value: packet.value });
        }
        break;
      case 'pong':
        if (this.isHost && this.phase === 'sync' && packet.value === this.sentAt) {
          this.latency = Math.min(this.latency, (performance.now() - this.sentAt) / 2000);
          if (++this.probes < 3) this.synchronize();
          else {
            this.write({ kind: 'go', value: Math.max(0.5, 3 - this.latency) });
            this.start(3);
          }
        }
        break;
      case 'go':
        if (!this.isHost && packet.value >= 0.5 && packet.value <= 3 && Number.isFinite(packet.value)) {
          this.start(packet.value);
        }
        break;
      case 'state':
        if (this.phase === 'race' && validState(packet.value)) this.events.state(snapshot(packet.value));
        break;
    }
  }

  private async prepare() {
    if (!this.ready) return;
    const id = this.session;
    this.phase = 'loading';
    this.deadline(60, '載入賽道逾時，請重試。');
    this.show('雙方載入賽道中…');
    try {
      await this.events.prepare();
      if (this.session !== id) return;
      this.localLoaded = true;
      if (this.isHost) this.synchronize();
      else {
        this.phase = 'sync';
        this.write({ kind: 'loaded' });
      }
    } catch {
      if (this.session === id) this.fail('無法載入賽道，請重新連線。');
    }
  }

  // 等待雙方完成場景載入，取三次往返的最短時間估算單程延遲，不依賴兩端系統時鐘。
  private synchronize() {
    if (!this.localLoaded || !this.remoteLoaded) return;
    this.phase = 'sync';
    this.sentAt = performance.now();
    this.write({ kind: 'ping', value: this.sentAt });
  }

  private start(seconds: number) {
    if (this.phase !== 'sync') return;
    clearTimeout(this.timer);
    this.phase = 'race';
    this.events.start(seconds);
  }
}
