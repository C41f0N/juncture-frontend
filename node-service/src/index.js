const express = require('express');
const { randomUUID } = require('crypto');
const { promises: fs } = require('fs');
const path = require('path');
const { Pool } = require('pg');

const app = express();
const port = Number(process.env.PORT || 4001);
const nodeId = process.env.NODE_ID || `node-${port}`;
const storageRoot = process.env.GIT_STORAGE_ROOT || '/tmp/juncture-git-store';
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

app.use(express.json());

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

async function ensureStorageRoot() {
  await fs.mkdir(path.join(storageRoot, 'repos'), { recursive: true });
}

async function ensureSchema() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      public_key TEXT PRIMARY KEY,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS repositories (
      repo_id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      owner_public_key TEXT NOT NULL REFERENCES users(public_key),
      leader_node TEXT,
      version INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW(),
      UNIQUE (owner_public_key, name)
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS repo_contributors (
      repo_id TEXT NOT NULL REFERENCES repositories(repo_id) ON DELETE CASCADE,
      public_key TEXT NOT NULL REFERENCES users(public_key),
      created_at TIMESTAMPTZ DEFAULT NOW(),
      PRIMARY KEY (repo_id, public_key)
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS repo_updates (
      update_id BIGSERIAL PRIMARY KEY,
      repo_id TEXT NOT NULL REFERENCES repositories(repo_id) ON DELETE CASCADE,
      actor_public_key TEXT NOT NULL REFERENCES users(public_key),
      head TEXT,
      message TEXT,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);
}

async function ensureUser(client, publicKey) {
  await client.query(
    'INSERT INTO users (public_key) VALUES ($1) ON CONFLICT (public_key) DO NOTHING',
    [publicKey]
  );
}

async function createRepoStorage(repoId, metadata) {
  const repoDir = path.join(storageRoot, 'repos', repoId);
  await fs.mkdir(repoDir, { recursive: true });
  await fs.mkdir(path.join(repoDir, 'refs', 'heads'), { recursive: true });
  await fs.writeFile(path.join(repoDir, 'metadata.json'), JSON.stringify(metadata, null, 2));
}

async function writeLatestUpdate(repoId, payload) {
  const updatePath = path.join(storageRoot, 'repos', repoId, 'latest-update.json');
  await fs.writeFile(updatePath, JSON.stringify(payload, null, 2));
}

function validateCreate(body) {
  if (!body || typeof body !== 'object') return 'Body must be a JSON object';
  if (!body.name || typeof body.name !== 'string') return 'Field "name" is required';
  if (!body.ownerPublicKey || typeof body.ownerPublicKey !== 'string') {
    return 'Field "ownerPublicKey" is required';
  }
  if (body.contributors && !Array.isArray(body.contributors)) {
    return 'Field "contributors" must be an array when provided';
  }
  return null;
}

app.get('/health', async (_, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'node ok', id: nodeId, db: 'ok' });
  } catch (err) {
    res.status(503).json({ status: 'node degraded', id: nodeId, db: 'down', message: err.message });
  }
});

app.get('/node/repos', async (req, res) => {
  const search = typeof req.query.q === 'string' ? req.query.q : null;
  const ownerPublicKey = typeof req.query.ownerPublicKey === 'string' ? req.query.ownerPublicKey : null;

  const where = [];
  const values = [];
  if (search) {
    values.push(`%${search}%`);
    where.push(`name ILIKE $${values.length}`);
  }
  if (ownerPublicKey) {
    values.push(ownerPublicKey);
    where.push(`owner_public_key = $${values.length}`);
  }

  const sql = `
    SELECT repo_id, name, owner_public_key, leader_node, version, created_at, updated_at
    FROM repositories
    ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
    ORDER BY updated_at DESC
  `;

  const { rows } = await pool.query(sql, values);
  res.json(ok(rows, { total: rows.length, nodeId }));
});

app.get('/node/repos/:repoId', async (req, res) => {
  const { rows } = await pool.query(
    `SELECT repo_id, name, owner_public_key, leader_node, version, created_at, updated_at
     FROM repositories WHERE repo_id = $1`,
    [req.params.repoId]
  );

  if (!rows.length) {
    res.status(404).json(fail('NOT_FOUND', 'Repository not found'));
    return;
  }

  const contributors = await pool.query(
    'SELECT public_key FROM repo_contributors WHERE repo_id = $1 ORDER BY public_key',
    [req.params.repoId]
  );

  res.json(
    ok({
      ...rows[0],
      contributors: contributors.rows.map((row) => row.public_key),
    })
  );
});

app.post('/node/repos', async (req, res) => {
  const validationError = validateCreate(req.body);
  if (validationError) {
    res.status(400).json(fail('BAD_REQUEST', validationError));
    return;
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const repoId = req.body.repoId || randomUUID();
    const ownerPublicKey = req.body.ownerPublicKey;
    const contributors = Array.from(
      new Set([ownerPublicKey, ...(req.body.contributors || []).filter(Boolean)])
    );

    await ensureUser(client, ownerPublicKey);
    for (const publicKey of contributors) {
      await ensureUser(client, publicKey);
    }

    await client.query(
      `INSERT INTO repositories (repo_id, name, owner_public_key, leader_node)
       VALUES ($1, $2, $3, $4)`,
      [repoId, req.body.name, ownerPublicKey, req.body.leaderNode || nodeId]
    );

    for (const publicKey of contributors) {
      await client.query(
        'INSERT INTO repo_contributors (repo_id, public_key) VALUES ($1, $2) ON CONFLICT DO NOTHING',
        [repoId, publicKey]
      );
    }

    await client.query('COMMIT');

    const metadata = {
      repoId,
      name: req.body.name,
      ownerPublicKey,
      contributors,
      createdAt: new Date().toISOString(),
      nodeId,
    };
    await createRepoStorage(repoId, metadata);

    res.status(201).json(ok({ ...metadata, leaderNode: req.body.leaderNode || nodeId, version: 0 }));
  } catch (err) {
    await client.query('ROLLBACK');
    if (err.code === '23505') {
      res.status(409).json(fail('CONFLICT', 'Repository with this owner/name already exists'));
      return;
    }
    res.status(500).json(fail('DB_ERROR', 'Failed to create repository', { message: err.message }));
  } finally {
    client.release();
  }
});

app.post('/node/repos/:repoId/updates', async (req, res) => {
  const repoId = req.params.repoId;
  const actorPublicKey = req.body && req.body.actorPublicKey;
  if (!actorPublicKey || typeof actorPublicKey !== 'string') {
    res.status(400).json(fail('BAD_REQUEST', 'Field "actorPublicKey" is required'));
    return;
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const repoResult = await client.query(
      'SELECT repo_id, owner_public_key, version FROM repositories WHERE repo_id = $1 FOR UPDATE',
      [repoId]
    );

    if (!repoResult.rows.length) {
      await client.query('ROLLBACK');
      res.status(404).json(fail('NOT_FOUND', 'Repository not found'));
      return;
    }

    const allowedResult = await client.query(
      `SELECT 1
       FROM repo_contributors
       WHERE repo_id = $1 AND public_key = $2`,
      [repoId, actorPublicKey]
    );

    if (!allowedResult.rows.length) {
      await client.query('ROLLBACK');
      res.status(403).json(fail('FORBIDDEN', 'Actor is not an owner or contributor'));
      return;
    }

    await ensureUser(client, actorPublicKey);
    await client.query(
      `INSERT INTO repo_updates (repo_id, actor_public_key, head, message)
       VALUES ($1, $2, $3, $4)`,
      [repoId, actorPublicKey, req.body.head || null, req.body.message || null]
    );

    const updateResult = await client.query(
      `UPDATE repositories
       SET version = version + 1, updated_at = NOW()
       WHERE repo_id = $1
       RETURNING repo_id, version, updated_at`,
      [repoId]
    );

    await client.query('COMMIT');

    const updated = updateResult.rows[0];
    await writeLatestUpdate(repoId, {
      repoId,
      actorPublicKey,
      head: req.body.head || null,
      message: req.body.message || null,
      version: updated.version,
      updatedAt: updated.updated_at,
      nodeId,
    });

    res.status(202).json(ok({
      repoId: updated.repo_id,
      version: updated.version,
      updatedAt: updated.updated_at,
    }));
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json(fail('DB_ERROR', 'Failed to record update', { message: err.message }));
  } finally {
    client.release();
  }
});

app.use((err, _req, res, _next) => {
  console.error('Unhandled node-service error:', err);
  res.status(500).json(fail('INTERNAL_ERROR', 'Unexpected server error'));
});

async function start() {
  await ensureStorageRoot();
  await ensureSchema();
  app.listen(port, () => {
    console.log(`Node ${nodeId} running on :${port}`);
  });
}

start().catch((err) => {
  console.error('Failed to start node-service:', err);
  process.exit(1);
});