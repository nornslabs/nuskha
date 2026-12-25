import "server-only";
import { createHmac, randomBytes } from "node:crypto";
import { isIPv6 } from "node:net";

// Only the fakes run without the service key, and their counts live no longer
// than the process does.
const PROCESS_SECRET = randomBytes(32).toString("hex");

const IPV4_AS_IPV6 = "0:0:0:0:0:ffff";

/** All eight groups, lower case and without leading zeros. */
function ipv6Groups(address: string): string[] {
  // The URL parser writes every spelling of an address the same way.
  const canonical = new URL(`http://[${address.split("%")[0]}]`).hostname.slice(1, -1);
  const [head, tail] = canonical.split("::").map((part) => (part ? part.split(":") : []));
  if (!tail) return head;
  return [...head, ...Array<string>(8 - head.length - tail.length).fill("0"), ...tail];
}

/** An IPv6 visitor is their whole /64; an IPv4 visitor is their one address. */
function visitorNetwork(address: string): string {
  if (!isIPv6(address)) return address;
  const groups = ipv6Groups(address);
  // An IPv4 address in IPv6 form: all of them share one /64, so keep it whole.
  if (groups.slice(0, 6).join(":") === IPV4_AS_IPV6) return groups.join(":");
  return `${groups.slice(0, 4).join(":")}::/64`;
}

/**
 * What a visitor is counted under, so that no address is saved (P4). Keyed by a
 * server secret: there are few enough addresses to try them all on a plain hash.
 */
export function hmacVisitorNetwork(address: string): string {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY || PROCESS_SECRET;
  return createHmac("sha256", secret).update(`visitor:${visitorNetwork(address)}`).digest("hex");
}
