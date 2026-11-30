import {NETWORKS} from "@/config/contracts";
import {relayHandlers} from "@/lib/relay";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const relay = relayHandlers(NETWORKS.testnet);
export const GET = relay.GET;
export const POST = relay.POST;
