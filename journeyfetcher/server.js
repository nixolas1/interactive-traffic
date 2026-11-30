import { elevations } from './elevations.js';
import express from 'express';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const run = promisify(execFile);
const root = fileURLToPath(new URL('../', import.meta.url));
const backend = path.join(root, 'journeyfetcher');
const today = () => new Intl.DateTimeFormat('sv-SE', {timeZone: 'Europe/Oslo'}).format(new Date());
const app = express();
const jobs = new Map();

function prepare(agency, day) {
    const fetched = today();
    const key = [fetched, agency, day].join('/');
    if (!jobs.has(key)) {
        jobs.set(key, run('python3', [path.join(backend, 'feed.py'), agency, day, fetched])
            .then(() => path.join(backend, 'output', key))
            .finally(() => jobs.delete(key)));
    }
    return jobs.get(key);
}

app.get(['/stops', '/journeys', '/elevations'], async (req, res) => {
    const {agency = 'ruter', date} = req.query;
    if (!['ruter', 'all', 'nsb'].includes(agency)) return res.status(400).send('Unknown agency');
    let day = today();
    if (date !== undefined) {
        if (typeof date !== 'string' || !/^\d{2}-\d{2}-\d{4}$/.test(date)) return res.sendStatus(400);
        day = date.split('-').reverse().join('-');
        const parsed = new Date(day);
        if (!Number.isFinite(+parsed) || parsed.toISOString().slice(0, 10) !== day) return res.sendStatus(400);
    }
    try {
        const folder = await prepare(agency, day);
        if (req.path === '/elevations') {
            const bytes = await elevations(folder);
            return res.type('json').set('Content-Encoding', 'gzip').send(bytes);
        }
        res.type('json').set('Content-Encoding', 'gzip').sendFile(path.join(folder, req.path.slice(1) + '.json.gz'));
    } catch (error) {
        console.error(error.message);
        res.status(502).send('Could not prepare the Entur timetable.');
    }
});

app.get('/cacheall', async (_req, res) => {
    try {
        const day = today();
        for (const agency of ['ruter', 'nsb', 'all']) await prepare(agency, day);
        res.send('Timetables cached.');
    } catch (error) {
        console.error(error.message);
        res.sendStatus(502);
    }
});

if (process.argv.includes('--production')) {
    app.use(express.static(path.join(root, 'dist')));
} else {
    const { createServer } = await import('vite');
    const vite = await createServer({root, server: {middlewareMode: true, hmr: false}});
    app.use(vite.middlewares);
}
const port = Number(process.env.PORT || 5173);
app.listen(port, '127.0.0.1', () => console.log('Interactive Traffic at http://127.0.0.1:' + port));
