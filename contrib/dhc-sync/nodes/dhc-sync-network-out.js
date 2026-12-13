// dhc-sync-network-out.js
//
// Sends a LAN scan (the LAN crawl's result in msg.payload) to the cloud, for
// the home this edge is linked to (darkfactory ADR 0032). Only on request:
// wire it behind a button, never behind a timer — a scan names the phones
// and laptops of the household. The cloud keeps the latest scan only.
//
// Out: msg.payload = { ok: true, at, devices } or { ok: false, error, status? },
//      msg.statusCode = 200 | 409 (not linked, no home, no scan) | 502.

"use strict";

module.exports = function (RED) {
    function DhcSyncNetworkOutNode(cfg) {
        RED.nodes.createNode(this, cfg);
        const node = this;
        node.syncCfg = RED.nodes.getNode(cfg.sync);

        if (!node.syncCfg) {
            node.status({ fill: "red", shape: "ring", text: "no config" });
        }

        node.on("input", async (msg, send, done) => {
            try {
                if (!node.syncCfg || typeof node.syncCfg.sendNetworkScan !== "function") {
                    msg.payload = { ok: false, error: "no_config" };
                    msg.statusCode = 409;
                } else {
                    const r = await node.syncCfg.sendNetworkScan(msg.payload);
                    msg.payload = r;
                    msg.statusCode = r.ok ? 200 : ["not_linked", "no_home", "no_scan"].includes(r.error) ? 409 : 502;
                    node.status(r.ok
                        ? { fill: "green", shape: "dot", text: `sent ${r.devices ?? ""} · ${new Date().toLocaleTimeString()}` }
                        : { fill: "red", shape: "ring", text: r.error });
                }
                send(msg);
                done();
            } catch (err) {
                node.status({ fill: "red", shape: "ring", text: "error" });
                msg.payload = { ok: false, error: "error" };
                msg.statusCode = 502;
                send(msg);
                done(err);
            }
        });
    }

    RED.nodes.registerType("dhc-sync-network-out", DhcSyncNetworkOutNode);
};
