import * as THREE from 'three';
export const DEG = Math.PI / 180;
export const T_UNDER = 61.46;   // from here on the illustrated underwater world is rendered
export const VFOV = 45;
export const L = 14;            // whale length (m)
export const B = new THREE.Vector3(1.1, 0, 0); // breach point
export const SUN_AZ = 23 * DEG, SUN_EL = 9.5 * DEG;
export const SUN = new THREE.Vector3(Math.sin(SUN_AZ) * Math.cos(SUN_EL), Math.sin(SUN_EL), -Math.cos(SUN_AZ) * Math.cos(SUN_EL)).normalize();
