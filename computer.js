// Vorm - the computer by spawn, Gorilla Tag style: press the keys with your hands to type a room
// code and join it, change your name, or turn your voice chat microphone on and off.
(function (V) {
  'use strict';
  const M = V.m;
  const ROWS = ['1234567890', 'QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];
  const SIDE = [['ROOM', 'NAME'], ['COLOR', 'MIC']]; // two small keys per row, then a big ENTER
  const KW = 20, KH = 23; // keyboard texture: 10 keys of 20 px (1.0 m) + a 80 px column (0.4 m); 4 rows

  class Computer {
    constructor(app) {
      this.app = app; this.c = app.worlds[1].computer;
      this.mode = 'room'; this.buf = ''; this.msg = ''; this.msgUntil = 0; this.flash = null; this.lastPress = [0, 0];
      this.scr = V.canvas(160, 100); this.kb = V.canvas(280, 92);
      const g = app.gfx, o = { nearest: true, clamp: true, mips: false };
      this.texS = g.texture(this.scr, o); this.texK = g.texture(this.kb, o);
      this.mS = M.m4compose(this.c.screen.pos, [0, 0, 0, 1], [this.c.screen.w, this.c.screen.h, 1], new Float32Array(16));
      this.mK = M.m4compose(this.c.board.pos, M.qaxis([1, 0, 0], -Math.PI / 2), [this.c.board.w, this.c.board.h, 1], new Float32Array(16));
      this.drawKeys(); this.drawScreen(0); this.nextDraw = 0;
    }
    // which key is under a hand that just touched the keyboard
    keyAt(p) {
      const k = this.c.keys, lx = p[0] - k.x0, lz = p[2] - k.z0;
      if (lx < 0 || lx > k.w || lz < 0 || lz > k.d) return null;
      const row = Math.min(3, Math.floor((lz / k.d) * 4));
      if (lx >= 1.0) return row === 2 ? 'CODES' : row === 3 ? 'ENTER' : SIDE[row][lx < 1.2 ? 0 : 1];
      const col = Math.min(9, Math.floor(lx / 0.1));
      if (row === 3 && col >= 7) return col===9?'DEL':'SPACE';
      return ROWS[row][col] || null;
    }
    say(t, now) { this.msg = t; this.msgUntil = now + 4000; }
    press(key, now, hand, pos) {
      const A = this.app, S = A.S;
      this.flash = { key, until: now + 170 }; this.drawKeys();
      if (A.sound) A.sound.playAt('key', pos || this.c.keys.centre || this.c.centre, 0.9, 0.95 + Math.random() * 0.1);
      A.buzz(hand, 0.5, 30);
      if (key === 'ROOM') { this.mode = 'room'; this.buf = ''; }
      else if (key === 'NAME') { this.mode = 'name'; this.buf = ''; }
      else if (key === 'CODES') { this.mode='codes'; this.buf=''; }
      else if (key === 'COLOR') { this.mode = 'color'; this.buf = ''; this.chan = this.chan || 0; }
      else if (this.mode === 'color' && (key === 'R' || key === 'G' || key === 'B')) this.chan = 'RGB'.indexOf(key);
      else if (this.mode === 'color' && /^[0-9]$/.test(key)) { const c = S.color.slice(); c[this.chan || 0] = +key; A.setColor(c); }
      else if (this.mode === 'color' && key === 'ENTER') this.say('COLOUR SAVED', now);
      else if (key === 'MIC') { A.setMic(S.mic === false); this.say('VOICE CHAT MIC ' + (S.mic === false ? 'OFF' : 'ON'), now); }
      else if (key === 'DEL') this.buf = this.buf.slice(0, -1);
      else if (key === 'ENTER') {
        if (!this.buf.trim()) this.say(this.mode === 'name' ? 'TYPE A NAME FIRST' : 'TYPE SOMETHING FIRST', now);
        else if(this.mode==='codes'){
          const code=this.buf;this.buf='';this.say('VERIFYING...',now);
          A.owner.unlock(code).then(ok=>{this.say(ok?'OWNER VERIFIED':'CODE / OWNER CHECK FAILED',performance.now());this.drawScreen(performance.now());});
        }
        else if(this.mode==='message'){
          const msg=this.buf.trim();this.buf='';if(A.owner.unlocked)A.owner.emit('message',[msg]);else this.say('OWNER ONLY',now);
        }
        else if (this.mode === 'room') { const r = V.cleanRoom(this.buf); A.joinRoom(r); this.say('JOINING ROOM ' + r.toUpperCase(), now); this.buf = ''; }
        else { A.setName(this.buf); this.say('NAME SET: ' + this.buf, now); this.buf = ''; }
      } else if (key === 'SPACE') { if(this.mode==='message'&&this.buf.length<72)this.buf+=' '; }
      else if (this.buf.length < (this.mode==='message'?72:12)) this.buf += key;
      this.drawScreen(now);
    }
    // called every frame with the hand taps of that frame
    update(now, taps) {
      for (const tp of taps) {
        if (tp.kind !== 'keys') continue;
        const key = this.keyAt(tp.pos);
        if (key && now - this.lastPress[tp.hand] > 180) { this.lastPress[tp.hand] = now; this.press(key, now, tp.hand, tp.pos); }
      }
      if (this.flash && now > this.flash.until) { this.flash = null; this.drawKeys(); }
      if (now > this.nextDraw) { this.nextDraw = now + 500; this.drawScreen(now); }
    }
    netLine() {
      const n = this.app.net; if (!n) return 'STARTING...';
      const i = n.info(), st = (n.statusText || '').toUpperCase();
      if (i.mode === 'relay') {
        if (!i.peers) return 'ONLINE - WAITING FOR PLAYERS';
        const relay = i.peers - i.direct;
        return 'ONLINE: ' + (i.direct ? i.direct + ' DIRECT' : '') + (i.direct && relay ? ', ' : '') + (relay ? relay + ' VIA RELAY' : '');
      }
      if (i.mode === 'peerjs') return 'PEERJS: ' + st;
      if (i.mode === 'room') return 'LIVE ROOM (NO VOICE HERE)';
      return st || 'OFFLINE';
    }
    drawScreen(now) {
      const A = this.app, S = A.S, x = this.scr.getContext('2d'), n = A.net ? A.net.players : 1;
      x.fillStyle = '#050805'; x.fillRect(0, 0, 160, 100);
      x.font = '8px monospace'; x.textBaseline = 'top';
      const line = (t, y, col) => { x.fillStyle = col || '#6fe36f'; x.fillText(String(t).slice(0, 32), 4, y); };
      line('VORM COMPUTER', 3, '#bfffbf');
      line('ROOM: ' + S.room.toUpperCase() + '  ' + n + (n === 1 ? ' PLAYER' : ' PLAYERS'), 14);
      line(this.netLine(), 24);
      const vs = A.ears && A.ears.stream ? (S.mic === false ? 'OFF' : 'ON') : 'NO MIC';
      line('VOICE CHAT: ' + vs, 34);
      x.fillStyle = '#2f6f2f'; x.fillRect(4, 45, 152, 1);
      if (this.mode === 'color') {
        const c = S.color, ch = this.chan || 0;
        line('COLOUR: PRESS R, G OR B', 49, '#bfffbf');
        x.font = '8px monospace';
        ['R', 'G', 'B'].forEach((k, i) => { x.fillStyle = i === ch ? '#ffffff' : '#6fe36f'; x.fillText((i === ch ? '>' : ' ') + k + ':' + c[i], 4 + i * 34, 59); });
        x.fillStyle = A.colorHex(c); x.fillRect(110, 57, 40, 11); x.strokeStyle = '#6fe36f'; x.strokeRect(110.5, 57.5, 39, 10);
        line('THEN A NUMBER 0-9', 70);
      } else {
        line(this.mode==='codes'?'ENTER A CODE:':this.mode==='message'?'GLOBAL MSG ('+this.buf.length+'/72)':this.mode === 'room' ? 'TYPE A ROOM CODE:' : 'TYPE YOUR NAME:', 49, '#bfffbf');
        line('> ' + (this.mode==='codes'?'*'.repeat(this.buf.length):this.buf.slice(-28)) + (Math.floor(now / 500) % 2 ? '_' : ' '), 59, '#ffffff');
        line('ENTER: OK   DEL: BACK', 70);
      }
      if (now < this.msgUntil) line(this.msg, 80, '#ffe680');
      else line('NAME: ' + S.name, 80);
      // what the Mimic can hear on this headset, and the last thing it understood (so you can tell if words work)
      const E = A.ears, heard = E && E.lastText && now - E.lastTextT < 12000;
      const ears = !E || E.mode === 'off' ? 'EARS: NO MIC' : !E.enabled ? 'EARS: MUTED' : E.whisperReady || (E.sr && E.srHits) ? 'EARS: UNDERSTANDS WORDS' : E.worker || E.whisperPending ? 'EARS: LEARNING WORDS ' + (E.loadPct || 0) + '%' : E.phrases ? 'EARS: LOCAL PHRASES READY' : E.whisperFailed && !E.sr ? 'EARS: WORDS FAILED, VOICE ONLY' : E.sr ? 'EARS: TRYING BROWSER WORDS' : 'EARS: VOICE ONLY';
      if (heard && Math.floor(now / 2500) % 2) line((E.lastLocal?'MATCHED: ':'HEARD: ') + E.lastText.toUpperCase().slice(0, 18), 90, '#9fd8ff');
      else if (Math.floor(now / 5000) % 2) line(ears, 90, '#9fd8ff');
      else line('ROOM NAME COLOR MIC CODES', 90, '#3f9f3f');
      A.gfx.updateTexture(this.texS, this.scr);
    }
    drawKeys() {
      const x = this.kb.getContext('2d');
      x.fillStyle = '#2a2622'; x.fillRect(0, 0, 280, 92);
      x.textAlign = 'center'; x.textBaseline = 'middle';
      const key = (label, cx, cy, w, h) => {
        const lit = this.flash && this.flash.key === label;
        const on = (label === 'CODES' && this.mode==='codes') || (label === 'ROOM' && this.mode === 'room') || (label === 'NAME' && this.mode === 'name') || (label === 'COLOR' && this.mode === 'color') || (label === 'MIC' && this.app.S.mic !== false);
        x.fillStyle = lit ? '#fff3a0' : on ? '#9fd59f' : '#b9b2a2'; x.fillRect(cx + 1, cy + 1, w - 2, h - 2);
        x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(cx + 1, cy + h - 4, w - 2, 3);
        x.fillStyle = '#1b1814'; x.font = (label.length > 3 ? 'bold 8px' : label.length > 1 ? 'bold 9px' : 'bold 12px') + ' monospace';
        x.fillText(label, cx + w / 2, cy + h / 2);
      };
      ROWS.forEach((r, j) => { for (let i = 0; i < r.length; i++) key(r[i], i * KW, j * KH, KW, KH); });
      key('SPACE',7*KW,3*KH,2*KW,KH); key('DEL',9*KW,3*KH,KW,KH);
      SIDE.forEach((r, j) => { key(r[0], 200, j * KH, 40, KH); key(r[1], 240, j * KH, 40, KH); });
      key('CODES',200,2*KH,80,KH); key('ENTER',200,3*KH,80,KH);
      this.app.gfx.updateTexture(this.texK, this.kb);
    }
    panels() {
      return [{ model: this.mS, tex: this.texS, tint: [1, 1, 1], unlit: 1 }, { model: this.mK, tex: this.texK, tint: [1, 1, 1], unlit: 0.5 }];
    }
  }
  V.Computer = Computer;
})(globalThis.V || (globalThis.V = {}));
