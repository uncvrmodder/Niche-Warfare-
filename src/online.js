import * as THREE from 'three';
import { Avatar } from './avatar.js';

const pack = part => part ? [...part.p.toArray(), ...part.q.toArray()].map(n => Math.round(n*10000)/10000) : null;
function follow(current, values, blend) {
  if (!values) return null;
  const p = new THREE.Vector3().fromArray(values), q = new THREE.Quaternion().fromArray(values,3).normalize();
  if (!current) return { p, q };
  current.p.lerp(p, blend);
  current.q.slerp(q, blend);
  return current;
}

// Reuse the rig and its GPU resources when someone switches outfits or leaves.
const spare = new Map();
export function acquire(who, fit) {
  const key = who + fit;
  const avatar = spare.get(key)?.pop() ?? new Avatar(who, fit);
  avatar.key = key;
  avatar.yaw = null;
  avatar.velocity.setScalar(0);
  avatar.setHeadVisible(true);
  return avatar;
}
export function release(avatar) {
  avatar.group.removeFromParent();
  if (!spare.has(avatar.key)) spare.set(avatar.key, []);
  spare.get(avatar.key).push(avatar);
}

export class Online {
  constructor(scene, camera, place, trace) {
    this.scene = scene;
    this.place = place;
    this.trace = trace;
    this.peers = new Map();
    this.hud = document.getElementById('hud');
    this.canvas = document.createElement('canvas');
    this.canvas.width = 1024;
    this.canvas.height = 96;
    const map = new THREE.CanvasTexture(this.canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    this.panel = new THREE.Mesh(new THREE.PlaneGeometry(0.86,0.081),
      new THREE.MeshBasicMaterial({ map, transparent:true, depthTest:false, depthWrite:false, toneMapped:false }));
    this.panel.position.set(0,-0.39,-1);
    this.panel.visible = false;
    this.panel.renderOrder = 100;
    camera.add(this.panel);
  }

  join(room, vr) {
    this.leave();
    this.room = room;
    this.vr = vr;
    this.notice = '';
    this.stats = 'Connecting…';
    this.display();
    const url = new URL('/play', location.href);
    url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    url.search = new URLSearchParams({ room, vr:vr ? 1 : 0 });
    const socket = this.socket = new WebSocket(url);
    socket.onmessage = event => {
      if (socket === this.socket) this.receive(JSON.parse(event.data));
    };
    socket.onclose = event => {
      if (socket !== this.socket) return;
      this.leave();
      this.vr = vr;
      this.stats = (event.reason || 'Disconnected') + ' · Solo practice · Return to menu to rejoin';
      this.display();
    };
  }

  leave() {
    this.socket?.close();
    this.socket = null;
    this.life = 0;
    this.next = 0;
    this.stats = this.notice = this.shown = '';
    this.hud.textContent = '';
    this.panel.visible = false;
    for (const peer of this.peers.values()) release(peer.avatar);
    this.peers.clear();
  }

  display() {
    const text = [this.stats, this.notice].filter(Boolean).join('   /   ');
    if (this.shown === text) return;
    this.shown = this.hud.textContent = text;
    if (!this.vr) return;
    const g = this.canvas.getContext('2d');
    g.clearRect(0,0,1024,96);
    g.fillStyle = '#09090dc9'; g.fillRect(0,0,1024,96);
    g.fillStyle = 'white'; g.font = 'bold 36px sans-serif'; g.textAlign = 'center';
    g.fillText(text,512,60,980);
    this.panel.material.map.needsUpdate = true;
    this.panel.visible = true;
  }

  receive(msg) {
    if (msg.type === 'spawn' || msg.type === 'correct') {
      if (msg.type === 'spawn') {
        this.id = msg.id;
        this.life = msg.life;
      }
      this.place(msg.x, msg.z, msg.type === 'spawn');
    } else if (msg.type === 'shot') {
      if (msg.id !== this.id) this.trace(new THREE.Vector3(...msg.start), new THREE.Vector3(...msg.end));
      if (msg.hit && (msg.id === this.id || msg.hit === this.id)) {
        this.notice = msg.id === this.id ? (msg.kill ? '+1 KO' : 'HIT') : (msg.kill ? 'RESPAWN' : '−25 HP');
        this.until = performance.now() + (msg.kill ? 1400 : 400);
        this.display();
      }
    } else if (msg.type === 'state') {
      const active = new Set();
      for (const {id, pose, hp, score, life, shield} of msg.players) {
        if (id === this.id) {
          this.stats = this.room + '  ·  ' + msg.players.length + '/4  ·  ' + hp + ' HP  ·  ' + score + ' KO' + (shield ? '  ·  Shield' : '');
          this.display();
          continue;
        }
        if (!pose) continue;
        active.add(id);
        let peer = this.peers.get(id);
        if (!peer || peer.avatar.key !== pose.who + pose.fit || peer.life !== life) {
          if (peer) release(peer.avatar);
          peer = { avatar:acquire(pose.who, pose.fit), life };
          this.peers.set(id, peer);
          this.scene.add(peer.avatar.group);
        }
        peer.pose = pose;
      }
      for (const [id,peer] of this.peers) if (!active.has(id)) {
        release(peer.avatar);
        this.peers.delete(id);
      }
    }
  }

  update(dt, eye, hands, scale, who, fit, fire) {
    const now = performance.now();
    if (this.notice && now > this.until) { this.notice = ''; this.display(); }
    if (!this.life) return;
    if ((fire || now >= this.next) && this.socket.readyState === WebSocket.OPEN && this.socket.bufferedAmount < 8192) {
      this.socket.send(JSON.stringify({ life:this.life, eye:pack(eye), R:pack(hands.R), L:pack(hands.L), scale, who, fit, fire }));
      this.next = now + 45;
    }
    const blend = 1 - Math.exp(-dt * 24);
    for (const peer of this.peers.values()) {
      for (const k of ['eye','R','L']) peer[k] = follow(peer[k], peer.pose[k], blend);
      peer.avatar.pose(dt, peer.eye, peer, peer.pose.scale);
    }
  }
}
