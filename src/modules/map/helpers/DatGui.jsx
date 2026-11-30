import {agencyQuery} from './Options';
import GUI from 'lil-gui';
import gear from '@primer/octicons/build/svg/gear-24.svg?raw';
import github from '@primer/octicons/build/svg/mark-github-24.svg?raw';

import global from './Global'
import {initializeJourneyData, updateScene, updateSizes, updateParticles} from '../Updaters'

const panel = document.querySelector('#settings-panel');
const settings = document.querySelector('#settings-button');
const close = document.querySelector('#settings-close');
settings.innerHTML = gear;
document.querySelector('#github-link').innerHTML = github;

function showPanel(open) {
    panel.hidden = !open;
    settings.setAttribute('aria-expanded', String(open));
    if (open) close.focus({preventScroll: true});
    else settings.focus({preventScroll: true});
}
window.toggleGui = () => showPanel(panel.hidden);
settings.onclick = window.toggleGui;
close.onclick = () => showPanel(false);

let idleTimer;
function wake(autoHide) {
    clearTimeout(idleTimer);
    document.body.classList.remove('pointer-idle');
    if (autoHide) idleTimer = setTimeout(() => document.body.classList.add('pointer-idle'), 3000);
}
for (const event of ['pointermove', 'pointerdown']) {
    window.addEventListener(event, e => wake(e.pointerType === 'mouse'), {passive: true});
}
window.addEventListener('wheel', () => wake(true), {passive: true});
window.addEventListener('keydown', e => {
    wake(false);
    if (e.key === 'Escape' && !panel.hidden) showPanel(false);
});
wake(matchMedia('(hover: hover)').matches);

export const addGui = () => {
    const options = global.options;
    const gui = new GUI({container: document.querySelector('#settings-controls'), title: 'Kartvalg'});
    gui.$title.style.display = 'none';
    const playback = gui.addFolder('Avspilling');
    playback.add(options.anim, 'speedMulti', {'Pause': 0, 'Sanntid': 1, '5×': 5, '20×': 20, '50×': 50, '100×': 100}).name('Hastighet');
    const timeRow = document.createElement('label');
    timeRow.className = 'settings-time';
    timeRow.textContent = 'Klokkeslett';
    const clock = document.createElement('input');
    clock.type = 'time';
    timeRow.append(clock);
    playback.$children.append(timeRow);
    const syncClock = () => {
        if (document.activeElement !== clock) clock.value = global.timeElement.textContent || '07:00';
    };
    new MutationObserver(syncClock).observe(global.timeElement, {childList: true});
    syncClock();
    clock.onchange = () => {
        if (!clock.value) return;
        const [hours, minutes] = clock.value.split(':').map(Number);
        const date = new Date(options.time.startTime);
        date.setHours(hours, minutes, 0, 0);
        if (+date < options.time.startTime) date.setDate(date.getDate() + 1);
        options.time.stamp = +date;
        rebuild();
    };
    const line = gui.addFolder('Kartvisning');
    line.add(options.points, 'size', 1, 16, 0.5).name('Prikkstørrelse').onChange(updateSizes);
    line.add(options.line, 'enabled').name('Vis rutelinjer').onChange(rebuild);
    line.add(options.line, 'width', 0.5, 10, 0.25).name('Linjebredde (px)').onChange(width => {
        for (const atom of global.activeAtoms) atom.line.material.linewidth = width;
        redraw();
    });
    function rebuild() {
        initializeJourneyData();
        if (global.journeyData) updateParticles(options.time.stamp);
        redraw();
    };
    function redraw() {
        if (global.composer) global.composer.render();
        else global.renderer.render(global.scene, global.camera);
    }
    let pending;
    async function setElevation(enabled) {
        const status = document.querySelector('#elevation-status');
        if (enabled && !global.elevations) {
            status.textContent = 'Henter stopphøyder…';
            try {
                pending ??= fetch('/elevations' + agencyQuery)
                    .then(response => {
                        if (!response.ok) throw new Error('Elevation request failed');
                        return response.json();
                    });
                global.elevations = await pending;
            } catch {
                pending = undefined;
                if (options.line.elevation) {
                    toggle.setValue(false);
                    status.textContent = 'Kunne ikke hente stopphøyder. Slå på valget igjen for å prøve på nytt.';
                }
                return;
            }
        }
        status.textContent = '';
        if (global.journeyData) rebuild();
    }
    const toggle = line.add(options.line, 'elevation').name('Følg stopphøyder').onChange(setElevation);
    setElevation(options.line.elevation);
    line.add(options.line, 'heightScale', 0.25, 10, 0.25).name('Høydeforstørrelse').onFinishChange(rebuild);
    line.add(options.scene, 'map').name('Bakgrunnskart over Oslo').onChange(value => updateScene('map', value));
    const data = gui.addFolder('Transportmidler').close();
    for (const [code, label] of Object.entries({
        0: 'Annen transport', 100: 'Tog', 401: 'T-bane', 700: 'Buss', 701: 'Regionbuss',
        900: 'Trikk', 1000: 'Båt', 1100: 'Fly'
    })) data.add(options.dataTypes, code).name(label).onChange(rebuild);

    const filters = [...data.controllers];
    const setAll = enabled => {
        for (const filter of filters) {
            options.dataTypes[filter.property] = enabled;
            filter.updateDisplay();
        }
        rebuild();
    };
    data.add({show: () => setAll(true)}, 'show').name('Velg alle');
    data.add({hide: () => setAll(false)}, 'hide').name('Fjern alle');

    const advanced = gui.addFolder('Avansert').close();
    const camera = advanced.addFolder('Kamera').close();
    for (const [key, label, min, max] of [
        ['fov', 'Synsfelt', 1, 175], ['near', 'Nærgrense', 0.001, 100], ['far', 'Fjerngrense', 1, 5000]
    ]) camera.add(global.camera, key, min, max).name(label).onChange(() => global.camera.updateProjectionMatrix());
    const projection = advanced.addFolder('Kartprojeksjon').close();
    for (const [key, label, min, max] of [
        ['maxToX', 'Øst–vest-skala', 0, 55], ['maxToY', 'Nord–sør-skala', 0, 55],
        ['minLat', 'Breddegrad', 59.2, 59.6], ['minLon', 'Lengdegrad', 10, 10.5]
    ]) projection.add(options.points, key, min, max).name(label).onFinishChange(rebuild);
    advanced.add(options.line, 'detail', 1, 10, 1).name('Kurvedetaljer').onFinishChange(rebuild);
    advanced.add(options.line, 'opacity', 0, 1).name('Linjestyrke').onFinishChange(rebuild);
    advanced.add(options.line, 'regionalColored').name('Egen regionbussfarge').onChange(rebuild);
    advanced.add(options.line, 'random').name('Tilfeldige linjefarger').onChange(rebuild);
    advanced.add(options.line, 'custom').name('Bruk valgt linjefarge').onChange(rebuild);
    advanced.addColor(options.line, 'customColor').name('Linjefarge').onFinishChange(rebuild);
    advanced.add(options.line, 'cleanupLines').name('Skjul avsluttede ruter');
    advanced.add(options.time, 'extraTime', 0, 1000000).name('Ettervisning (ms)');
    advanced.add(options.scene, 'fog', 0, 1).name('Tåke').onChange(value => updateScene('fog', value));
    advanced.addColor(options.scene, 'bg').name('Bakgrunnsfarge').onChange(value => updateScene('bg', value));
    advanced.add(options.debug, 'debug').name('Vis rute-ID ved klikk');
}
