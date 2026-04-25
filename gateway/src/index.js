const express = require('express');
const reposRouter = require('./routes/repos');
const nodesRouter = require('./routes/nodes');
const { router: authRouter } = require('./middleware/auth');

const app = express();
const port = Number(process.env.PORT || 3000);

app.use(express.json());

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