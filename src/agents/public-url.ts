// Guards for the addresses our code opens: some come from the model, which reads pages
// written by others, so they must not reach our own machine or network.

import { lookup } from "node:dns/promises";
import { BlockList, isIPv6 } from "node:net";

const PRIVATE = new BlockList();
for (const [address, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["224.0.0.0", 3],
] as const)
  PRIVATE.addSubnet(address, prefix, "ipv4");
for (const [address, prefix] of [
  ["::", 96],
  // Addresses that stand for an IPv4 one: NAT64, Teredo, 6to4.
  ["64:ff9b::", 96],
  ["64:ff9b:1::", 48],
  ["2001::", 32],
  ["2002::", 16],
  ["fc00::", 7],
  ["fe80::", 10],
  ["fec0::", 10],
  ["ff00::", 8],
] as const)
  PRIVATE.addSubnet(address, prefix, "ipv6");

/** An https address with a public-looking host name: no IP, port, user or internal name. */
export function isPublicUrl(url: string): boolean {
  if (!URL.canParse(url)) return false;
  const { protocol, port, username, hostname } = new URL(url);
  return (
    protocol === "https:" &&
    !port &&
    !username &&
    /^([a-z0-9-]+\.)+[a-z]{2,}$/i.test(hostname) &&
    !/\.(local|internal)$/i.test(hostname)
  );
}

export function isPrivateAddress(address: string): boolean {
  // Also matches IPv4 addresses written as IPv6 ("::ffff:10.0.0.1").
  return PRIVATE.check(address, isIPv6(address) ? "ipv6" : "ipv4");
}

/**
 * Also checks where the host name leads. Throws if the name doesn't exist, or if the time
 * is over: `lookup` has no time limit of its own.
 */
export async function leadsToPublicHost(
  url: string,
  signal?: AbortSignal,
): Promise<boolean> {
  if (!isPublicUrl(url)) return false;
  signal?.throwIfAborted();
  const stopped = new Promise<never>((_resolve, reject) => {
    signal?.addEventListener("abort", () => reject(signal.reason as Error), {
      once: true,
    });
  });
  const found = await Promise.race([
    lookup(new URL(url).hostname, { all: true }),
    stopped,
  ]);
  return !found.some(({ address }) => isPrivateAddress(address));
}
