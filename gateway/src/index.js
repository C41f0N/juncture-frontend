const express = require('express');
const app = express();
app.use(express.json());
app.get('/health', (_, res) => res.json({ status: 'gateway ok' }));
app.listen(3000, () => console.log('Gateway running on :3000'));