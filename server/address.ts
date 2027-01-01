import type { NetworkInterfaceInfo } from 'node:os';

const VIRTUAL = /^(lo|docker|podman|veth|virbr|br-|cni|tun|tap|wg|tailscale|zt)/;

/** Picks the address phones on the home network can reach. Skips container, VM and VPN interfaces. */
export function lanAddress(interfaces: NodeJS.Dict<NetworkInterfaceInfo[]>): string | null {
  for (const [name, addresses] of Object.entries(interfaces)) {
    if (VIRTUAL.test(name)) continue;
    const found = addresses?.find((a) => a.family === 'IPv4' && !a.internal);
    if (found) return found.address;
  }
  return null;
}
