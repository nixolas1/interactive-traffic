import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync, gunzipSync } from 'node:zlib';
import { fromArrayBuffer } from 'geotiff';

const tileDirectory = new URL('./output/worlddem-90/', import.meta.url);
const jobs = new Map();

function tileName(lat, lon) {
    const coordinate = (n, positive, negative, digits) =>
        (n < 0 ? negative : positive) + String(Math.abs(n)).padStart(digits, '0') + '_00';
    return 'Copernicus_DSM_COG_30_' + coordinate(Math.ceil(lat) - 1, 'N', 'S', 2)
        + '_' + coordinate(Math.floor(lon), 'E', 'W', 3) + '_DEM';
}

async function atomicWrite(file, bytes) {
    const temporary = file + '.' + randomUUID();
    await writeFile(temporary, bytes);
    await rename(temporary, file);
}

async function tileBytes(name) {
    const file = new URL(name + '.tif', tileDirectory);
    try {
        return await readFile(file);
    } catch (error) {
        if (error.code !== 'ENOENT') throw error;
    }
    const response = await fetch('https://copernicus-dem-90m.s3.amazonaws.com/' + name + '/' + name + '.tif',
        {signal: AbortSignal.timeout(60000)});
    if (response.status === 404) return null;
    if (!response.ok) throw new Error('Elevation tile download failed: ' + response.status);
    const bytes = Buffer.from(await response.arrayBuffer());
    await atomicWrite(fileURLToPath(file), bytes);
    return bytes;
}

async function sampleTile(name, stops, heights) {
    const bytes = await tileBytes(name);
    if (!bytes) return;
    const tiff = await fromArrayBuffer(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
    const image = await tiff.getImage();
    const [west, north] = image.getOrigin();
    const [dx, dy] = image.getResolution();
    const width = image.getWidth(), height = image.getHeight();
    const [samples] = await image.readRasters({samples: [0]});
    const noData = image.getGDALNoData();
    for (const [id, {lat, lon}] of stops) {
        const x = Math.max(0, Math.min(width - 1, Math.round((lon - west) / dx)));
        const y = Math.max(0, Math.min(height - 1, Math.round((lat - north) / dy)));
        const value = samples[y * width + x];
        if (Number.isFinite(value) && value !== noData) heights[id] = Math.round(value);
    }
}

async function build(folder) {
    const result = path.join(folder, 'elevations.json.gz');
    try {
        return await readFile(result);
    } catch (error) {
        if (error.code !== 'ENOENT') throw error;
    }
    const stops = JSON.parse(gunzipSync(await readFile(path.join(folder, 'stops.json.gz'))));
    const tiles = new Map();
    for (const entry of Object.entries(stops)) {
        const {lat, lon} = entry[1];
        const tile = tileName(lat, lon);
        if (!tiles.has(tile)) tiles.set(tile, []);
        tiles.get(tile).push(entry);
    }
    const heights = {};
    await mkdir(tileDirectory, {recursive: true});
    const remaining = tiles.entries();
    async function worker() {
        for (const [name, entries] of remaining) await sampleTile(name, entries, heights);
    }
    await Promise.all([worker(), worker(), worker()]);
    const bytes = gzipSync(JSON.stringify(heights));
    await atomicWrite(result, bytes);
    return bytes;
}

export function elevations(folder) {
    if (!jobs.has(folder)) jobs.set(folder, build(folder).finally(() => jobs.delete(folder)));
    return jobs.get(folder);
}
