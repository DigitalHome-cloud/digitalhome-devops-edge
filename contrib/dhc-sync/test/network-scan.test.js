// The LAN scan sent to the cloud (darkfactory ADR 0032): the wire body carries
// what the cloud reads and nothing more, the home comes from the token, and the
// client tells apart what the cloud answers. Addresses are invented.
import { describe, it, expect, vi } from "vitest";
import { createRequire } from "node:module";
import { DhcOAuthClient } from "../lib/oauth-device-flow.js";

const require = createRequire(import.meta.url);
const { networkScanPayload } = require("../nodes/dhc-sync-config.js");

const reply = (status, body) => vi.fn().mockResolvedValue({ status, json: async () => body });
const client = (fetchImpl) => new DhcOAuthClient({ baseUrl: "https://api.example.com/edge/v1", clientId: "digitalhome-edge", scope: "edge.link", fetchImpl });

describe("the LAN scan", () => {
    it("keeps ip, mac, vendor, hostname, ports and role; names no home", () => {
        const p = networkScanPayload({
            scanned_at: "2026-12-13T10:00:00.000Z", subnet: "10.0.0.0/24",
            devices: [
                { ip: "10.0.0.1", mac: "aa:bb:cc:00:00:01", vendor: null, hostname: null, ports: [80, 443], role: "gateway", type: "router" },
                { ip: "10.0.0.7", mac: "aa:bb:cc:00:00:07", vendor: "devolo", ports: [], role: "network" },
                { mac: "no ip" },
            ],
        });
        expect(p).toEqual({
            at: "2026-12-13T10:00:00.000Z",
            devices: [
                { ip: "10.0.0.1", mac: "aa:bb:cc:00:00:01", ports: [80, 443], role: "gateway" },
                { ip: "10.0.0.7", mac: "aa:bb:cc:00:00:07", vendor: "devolo", role: "network" },
            ],
        });
        expect(p.homeId).toBeUndefined();
        expect(networkScanPayload(null)).toBeNull();
        expect(networkScanPayload({ devices: "x" })).toBeNull();
    });

    it("posts to /network/scan with the device token", async () => {
        const f = reply(200, { status: "ok", at: "2026-12-13T10:00:00.000Z", devices: 2 });
        const r = await client(f).postNetworkScan("tok", { at: "x", devices: [] });
        expect(r).toEqual({ kind: "ok", data: { status: "ok", at: "2026-12-13T10:00:00.000Z", devices: 2 } });
        const [url, init] = f.mock.calls[0];
        expect(url).toBe("https://api.example.com/edge/v1/network/scan");
        expect(init.headers.Authorization ?? init.headers.authorization).toBe("Bearer tok");
    });

    it("tells apart refused, revoked and other answers", async () => {
        expect((await client(reply(401, {})).postNetworkScan("t", {})).kind).toBe("unauthorized");
        expect((await client(reply(403, { error: "forbidden" })).postNetworkScan("t", {})).kind).toBe("forbidden");
        expect((await client(reply(410, {})).postNetworkScan("t", {})).kind).toBe("gone");
        expect((await client(reply(500, {})).postNetworkScan("t", {})).kind).toBe("error");
    });
});
