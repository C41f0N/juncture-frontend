function hash(input) {
    let h = 0;
    for (let i = 0; i < input.length; i += 1) {
        h = (h << 5) - h + input.charCodeAt(i);
        h |= 0;
    }
    return Math.abs(h);
}

function pickLeaderNode(repoId, nodes) {
    if (!Array.isArray(nodes) || nodes.length === 0) {
        return null;
    }
    const index = hash(repoId) % nodes.length;
    return nodes[index];
}

const DEFAULT_LEASE_TTL_MS = Number(process.env.LEASE_TTL_MS || 30000);
const leases = new Map();

function nowMs() {
    return Date.now();
}

function getLease(repoId) {
    const lease = leases.get(repoId);
    if (!lease) {
        return null;
    }
    return { ...lease };
}

function assignLease(repoId, nodes, options) {
    const ttlMs = Number((options && options.ttlMs) || DEFAULT_LEASE_TTL_MS);
    const preferredNode = options && options.preferredNode;
    if (!Array.isArray(nodes) || nodes.length === 0) {
        return null;
    }

    const previous = leases.get(repoId);
    const leaderNode = preferredNode && nodes.includes(preferredNode)
        ? preferredNode
        : pickLeaderNode(repoId, nodes);

    const term = !previous
        ? 1
        : previous.leaderNode === leaderNode
            ? previous.term
            : previous.term + 1;

    const lease = {
        repoId,
        leaderNode,
        term,
        ttlMs,
        assignedAt: nowMs(),
        expiresAt: nowMs() + ttlMs,
    };

    leases.set(repoId, lease);
    return { ...lease };
}

function isLeaseExpired(lease) {
    if (!lease) {
        return true;
    }
    return nowMs() >= lease.expiresAt;
}

function renewLease(repoId, ttlMs) {
    const lease = leases.get(repoId);
    if (!lease) {
        return null;
    }

    const nextTtlMs = Number(ttlMs || lease.ttlMs || DEFAULT_LEASE_TTL_MS);
    const renewed = {
        ...lease,
        ttlMs: nextTtlMs,
        expiresAt: nowMs() + nextTtlMs,
    };
    leases.set(repoId, renewed);
    return { ...renewed };
}
let rrCounter = 0;

function pickRoundRobin(nodes) {
    if (!nodes.length) return null;
    const node = nodes[rrCounter % nodes.length];
    rrCounter += 1;
    return node;
}

module.exports = {
    pickLeaderNode,
    pickRoundRobin,   
    getLease,
    assignLease,
    isLeaseExpired,
    renewLease,
};
