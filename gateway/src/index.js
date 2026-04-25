const express = require('express');
const cors = require('cors');
const reposRouter = require('./routes/repos');
const nodesRouter = require('./routes/nodes');
const { router: authRouter } = require('./middleware/auth');

const app = express();
const port = Number(process.env.PORT || 3000);
const allowedOrigins = (process.env.CORS_ORIGINS || 'http://localhost:5173,http://127.0.0.1:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

app.use(express.json());
app.use(
    cors({
        origin: allowedOrigins,
        methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
        allowedHeaders: ['Content-Type', 'Authorization'],
    })
);

app.use('/api/auth', authRouter);
app.use('/api/repos', reposRouter);
app.use('/api/nodes', nodesRouter);

app.get('/health', (_, res) => res.json({ status: 'gateway ok' }));
app.use((err, _req, res, _next) => {
    console.error('Unhandled gateway error:', err);
    res.status(500).json({
        ok: false,
        error: {
            code: 'INTERNAL_ERROR',
            message: 'Unexpected server error',
        },
    });
});

app.listen(port, () => console.log(`Gateway running on :${port}`));