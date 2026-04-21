const express = require('express');
const app = express();
app.use(express.json());
app.get('/health', (_, res) => res.json({ status: 'node ok', id: process.env.NODE_ID }));
app.listen(process.env.PORT || 4001, () =>
  console.log(`Node ${process.env.NODE_ID} running on :${process.env.PORT || 4001}`)
);