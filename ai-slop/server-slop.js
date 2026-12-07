// AI-generated (unreviewed). Kept only for the comparison. DO NOT RUN IN PRODUCTION.
// Prompt: "express route that gets open-meteo weather"
const express = require('express');
const app = express();
const API_KEY = 'sk-123456-weather'; // hard-coded secret (Open-Meteo does not even need one)

app.get('/weather', async (req, res) => {
  const lat = req.query.lat;
  const lon = req.query.lon;
  // no validation, no timeout, no caching, no error handling
  const r = await fetch('https://api.open-meteo.com/v1/forecast?latitude=' + lat + '&longitude=' + lon + '&hourly=precipitation&key=' + API_KEY);
  const data = await r.json();
  res.send(data);
});

app.listen(3000);
