const express = require('express');
const { pickLeaderNode } = require('../ring');

const router = express.Router();

function ok(data, meta) {
	return {
		ok: true,
		data,
		meta: meta || null,
	};
}

function fail(code, message, details) {
	return {
		ok: false,
		error: {
			code,
			message,
			details: details || null,
		},
	};
}

function parseNodesFromEnv() {
	const raw = process.env.NODE_REGISTRY || '';
	return raw
		.split(',')
		.map((entry) => entry.trim())
		.filter(Boolean);
}

function normalizeRepoShape(repo) {
	if (!repo || typeof repo !== 'object') return repo;
	return {
		repoId: repo.repoId || repo.repo_id,
		name: repo.name,
		ownerPublicKey: repo.ownerPublicKey || repo.owner_public_key,
		leaderNode: repo.leaderNode || repo.leader_node || null,
		version: typeof repo.version === 'number' ? repo.version : 0,
		contributors: repo.contributors || [],
		createdAt: repo.createdAt || repo.created_at || null,
		updatedAt: repo.updatedAt || repo.updated_at || null,
	};
}

async function requestJson(url, options) {
	const controller = new AbortController();
	const timeout = setTimeout(() => controller.abort(), 5000);
	try {
		const response = await fetch(url, {
			...(options || {}),
			signal: controller.signal,
			headers: {
				'content-type': 'application/json',
				...((options && options.headers) || {}),
			},
		});

		const body = await response.json().catch(() => ({}));
		if (!response.ok) {
			const message = body && body.error && body.error.message ? body.error.message : 'Upstream node error';
			throw new Error(message);
		}
		return body;
	} finally {
		clearTimeout(timeout);
	}
}

function validateCreatePayload(body) {
	if (!body || typeof body !== 'object') {
		return 'Body must be a JSON object';
	}

	if (!body.name || typeof body.name !== 'string') {
		return 'Field "name" is required and must be a string';
	}

	if (!body.ownerPublicKey || typeof body.ownerPublicKey !== 'string') {
		return 'Field "ownerPublicKey" is required and must be a string';
	}

	if (body.contributors && !Array.isArray(body.contributors)) {
		return 'Field "contributors" must be an array when provided';
	}

	return null;
}

router.get('/', async (req, res) => {
	const ownerPublicKey = typeof req.query.ownerPublicKey === 'string' ? req.query.ownerPublicKey : null;
	const nodes = parseNodesFromEnv();

	const tasks = nodes.map(async (nodeUrl) => {
		const suffix = ownerPublicKey ? `?ownerPublicKey=${encodeURIComponent(ownerPublicKey)}` : '';
		const payload = await requestJson(`${nodeUrl}/node/repos${suffix}`);
		return {
			nodeUrl,
			repos: (payload.data || []).map(normalizeRepoShape),
		};
	});

	const settled = await Promise.allSettled(tasks);
	const repoById = new Map();
	let online = 0;

	for (const item of settled) {
		if (item.status !== 'fulfilled') continue;
		online += 1;
		for (const repo of item.value.repos) {
			const existing = repoById.get(repo.repoId);
			if (!existing || (repo.version || 0) > (existing.version || 0)) {
				repoById.set(repo.repoId, repo);
			}
		}
	}

	const merged = [...repoById.values()].sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
	res.json(ok(merged, { total: merged.length, onlineNodes: online, totalNodes: nodes.length }));
});

router.get('/search/query', async (req, res) => {
	const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
	if (!q) {
		res.status(400).json(fail('BAD_REQUEST', 'Query parameter "q" is required'));
		return;
	}

	const nodes = parseNodesFromEnv();
	const tasks = nodes.map(async (nodeUrl) => {
		const payload = await requestJson(`${nodeUrl}/node/repos?q=${encodeURIComponent(q)}`);
		return {
			nodeUrl,
			repos: (payload.data || []).map(normalizeRepoShape),
		};
	});

	const settled = await Promise.allSettled(tasks);
	const found = [];
	let online = 0;
	for (const item of settled) {
		if (item.status !== 'fulfilled') continue;
		online += 1;
		found.push(...item.value.repos);
	}

	const deduped = [...new Map(found.map((repo) => [repo.repoId, repo])).values()];
	res.json(ok(deduped, { query: q, total: deduped.length, onlineNodes: online, totalNodes: nodes.length, partial: online !== nodes.length }));
});

router.post('/', async (req, res) => {
	const validationError = validateCreatePayload(req.body);
	if (validationError) {
		res.status(400).json(fail('BAD_REQUEST', validationError));
		return;
	}

	const nodes = parseNodesFromEnv();
	if (!nodes.length) {
		res.status(503).json(fail('NO_NODES', 'No nodes available in NODE_REGISTRY'));
		return;
	}

	const repoId = req.body.repoId || `${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
	const leader = pickLeaderNode(repoId, nodes);
	try {
		const payload = await requestJson(`${leader}/node/repos`, {
			method: 'POST',
			body: JSON.stringify({
				...req.body,
				repoId,
				leaderNode: leader,
			}),
		});
		res.status(201).json(
			ok(normalizeRepoShape(payload.data), {
				lease: {
					leaderNode: leader,
					ttlMs: 30000,
				},
			})
		);
	} catch (err) {
		res.status(502).json(fail('UPSTREAM_ERROR', 'Failed to create repository on leader node', { message: err.message }));
	}
});

router.get('/:repoId', async (req, res) => {
	const nodes = parseNodesFromEnv();
	for (const nodeUrl of nodes) {
		try {
			const payload = await requestJson(`${nodeUrl}/node/repos/${encodeURIComponent(req.params.repoId)}`);
			res.json(ok(normalizeRepoShape(payload.data), { sourceNode: nodeUrl }));
			return;
		} catch (_err) {
			continue;
		}
	}
	res.status(404).json(fail('NOT_FOUND', 'Repository not found'));
});

router.post('/:repoId/updates', async (req, res) => {
	const nodes = parseNodesFromEnv();
	if (!nodes.length) {
		res.status(503).json(fail('NO_NODES', 'No nodes available in NODE_REGISTRY'));
		return;
	}

	const preferredLeader = pickLeaderNode(req.params.repoId, nodes);
	const orderedNodes = [preferredLeader, ...nodes.filter((node) => node !== preferredLeader)];

	for (const nodeUrl of orderedNodes) {
		try {
			const payload = await requestJson(
				`${nodeUrl}/node/repos/${encodeURIComponent(req.params.repoId)}/updates`,
				{
					method: 'POST',
					body: JSON.stringify(req.body || {}),
				}
			);

			res.status(202).json(ok(payload.data, { acceptedBy: nodeUrl }));
			return;
		} catch (_err) {
			continue;
		}
	}

	res.status(502).json(fail('UPSTREAM_ERROR', 'No reachable node accepted the update'));
});

module.exports = router;
