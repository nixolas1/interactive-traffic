import {defineConfig} from 'vite';
import {execFileSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {gunzipSync} from 'node:zlib';
import {elevations} from './journeyfetcher/elevations.js';

export default defineConfig(({command}) => {
    const snapshot = {day: null, files: {}};
    return {
        base: './',
        plugins: [{
            name: 'timetable-snapshot',
            async buildStart() {
                if (command !== 'build') return;
                snapshot.day = new Intl.DateTimeFormat('sv-SE', {timeZone: 'Europe/Oslo'}).format(new Date());
                for (const agency of ['all', 'ruter']) {
                    execFileSync('python3', ['journeyfetcher/feed.py', agency, snapshot.day, snapshot.day], {stdio: 'inherit'});
                    const folder = path.join('journeyfetcher/output', snapshot.day, agency, snapshot.day);
                    snapshot.files[agency] = {};
                    for (const name of ['journeys', 'stops', 'elevations']) {
                        const source = name === 'elevations' ? await elevations(folder)
                            : await readFile(path.join(folder, name + '.json.gz'));
                        if (name === 'journeys' && gunzipSync(source).toString('utf8', 0, 2) === '{}') {
                            this.error('No scheduled journeys for ' + agency + ' on ' + snapshot.day);
                        }
                        const hash = createHash('sha256').update(source).digest('hex').slice(0, 16);
                        // A binary suffix prevents static hosts from transparently decoding a .gz asset.
                        const fileName = 'data/' + agency + '-' + name + '-' + hash + '.bin';
                        this.emitFile({type: 'asset', fileName, source});
                        snapshot.files[agency][name] = fileName;
                    }
                }
            },
            resolveId(id) { if (id === 'virtual:timetable') return '\0virtual:timetable'; },
            load(id) {
                if (id === '\0virtual:timetable') return 'export default ' + JSON.stringify(snapshot);
            }
        }]
    };
});
