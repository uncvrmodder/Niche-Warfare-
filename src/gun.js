// Compact pistol. Points down -Z with the grip at the origin, so it drops straight into a hand.
import * as THREE from 'three';

export const MUZZLE = new THREE.Vector3(0, 0.062, -0.165);

export function createGun() {
  const gun = new THREE.Group(), slide = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: 0x4a4d52, metalness: 0.85, roughness: 0.36 });
  const polymer = new THREE.MeshStandardMaterial({ color: 0x17181a, roughness: 0.75 });
  const dot = new THREE.MeshBasicMaterial({ color: 0xcbb2e6 });
  const box = (w, h, d, mat, x, y, z, parent = gun, rx = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z); m.rotation.x = rx; m.castShadow = true; parent.add(m); return m;
  };
  box(0.026, 0.028, 0.185, steel, 0, 0.064, -0.065, slide);
  box(0.018, 0.005, 0.183, steel, 0, 0.0795, -0.065, slide);
  for (let i = 0; i < 6; i++) box(0.0275, 0.022, 0.0025, polymer, 0, 0.064, 0.002 + i * 0.0045, slide);
  box(0.0275, 0.012, 0.03, polymer, 0, 0.071, -0.06, slide); // ejection port
  box(0.004, 0.007, 0.006, polymer, 0, 0.085, -0.148, slide);
  for (const s of [-1, 1]) {
    box(0.006, 0.008, 0.007, polymer, s * 0.007, 0.085, 0.018, slide);
    box(0.0025, 0.0025, 0.001, dot, s * 0.007, 0.0865, 0.022, slide);
  }
  box(0.0025, 0.0025, 0.001, dot, 0, 0.0865, -0.1445, slide);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.0075, 0.0075, 0.02, 16), polymer);
  barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0.062, -0.155); gun.add(barrel, slide);
  box(0.024, 0.018, 0.16, polymer, 0, 0.041, -0.066);
  box(0.02, 0.012, 0.055, polymer, 0, 0.028, -0.115); // rail
  box(0.027, 0.105, 0.046, polymer, 0, -0.012, 0.008, gun, -0.2);
  box(0.03, 0.01, 0.052, steel, 0, -0.063, 0.019, gun, -0.2);
  box(0.01, 0.004, 0.05, polymer, 0, 0.004, -0.045);
  box(0.01, 0.034, 0.004, polymer, 0, 0.02, -0.069);
  const trigger = box(0.006, 0.022, 0.005, steel, 0, 0.022, -0.04);

  return {
    group: gun,
    // kick: 1 right after a shot, fading to 0. pull: 0..1 trigger travel.
    update(kick, pull) { slide.position.z = kick * 0.032; trigger.rotation.x = -pull * 0.4; },
  };
}
