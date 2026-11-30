import {clockTime} from './helpers/timetable';
import * as THREE from "three";
import global from './helpers/Global'
import {convertJourneyToAtom} from './DataProcessing'

// update state of all particles (position, color, size)
export const updateParticles = (time) => {
    let positions = global.geometry.getAttribute("position");

    for (let i = 0; i < global.activeAtoms.length; i++){
        const atom = global.activeAtoms[i];
        const ai = atom.index * 3;
        const pos = newPosition(atom, time);

        positions.array[ai] = pos[0];
        positions.array[ai + 1] = pos[1];
        positions.array[ai + 2] = pos[2];
        //color
        //size
    }

    positions.needsUpdate = true;
}

// Keep GPU geometry only for journeys visible at the selected time.
let previousMinute;
export function cleanUp() {
    for (const atom of global.activeAtoms) {
        global.routes.remove(atom.line);
        atom.line.geometry.dispose();
        atom.line.material.dispose();
    }
    global.activeAtoms = [];
    global.pVisibility.fill(0);
    previousMinute = undefined;
}

export function initializeJourneyData() {
    cleanUp();
    if (global.journeyData) updateAtomsActiveState(global.options.time.stamp);
}

export function updateAtomsActiveState(time) {
    const minute = Math.floor(time / 60000) * 60000;
    const sequential = minute === previousMinute + 60000;
    if (!sequential && minute !== previousMinute) cleanUp();
    if (minute === previousMinute) return;
    previousMinute = minute;
    const options = global.options;
    global.activeAtoms = global.activeAtoms.filter(atom => {
        if (!options.line.cleanupLines || atom.stop + options.time.extraTime >= time) return true;
        global.routes.remove(atom.line);
        atom.line.geometry.dispose();
        atom.line.material.dispose();
        global.pVisibility[atom.index] = 0;
        return false;
    });
    const slots = sequential ? [global.journeyData[minute] || {}] :
        Object.entries(global.journeyData).filter(([start]) => Number(start) <= minute).map(([, trips]) => trips);
    let index = 0;
    for (const trips of slots) {
        for (const [id, trip] of Object.entries(trips)) {
            if (!options.dataTypes[trip.vehicleType] || trip.endTime + options.time.extraTime < time) continue;
            while (global.pVisibility[index] && index < global.pVisibility.length) index++;
            if (index >= global.pVisibility.length) break;
            const atom = convertJourneyToAtom(trip, id);
            atom.index = index;
            global.activeAtoms.push(atom);
            global.pVisibility[index] = 1;
            global.pColors.set(atom.color, index * 3);
            if (options.line.enabled) global.routes.add(atom.line);
        }
    }
    global.geometry.getAttribute('color').needsUpdate = true;
    global.geometry.getAttribute('visible').needsUpdate = true;
}

// get the updated position of a atom, based on the current time.
const newPosition = (atom, time) => {
    const fraction = getTripFraction(atom.start, atom.stop, time);
    const point = atom.line.spline.getPointAt(fraction)
    return [point.x, point.y, point.z];
}

// get number between 0 and 1 for a journey's progress, based on the time
// elapsed time / trip duration = how far along vehicle is. Max value is 1
const getTripFraction = (start, stop, time) => {
    const fraction = (time - start) / (stop - start);
    // fraction -= Math.sin((((time - start) / (stop - start)) / (stop - start)) * Math.PI) * speed

    // limit value between 1 and 0
    return fraction > 1 ? 1 : fraction < 0 ? 0 : fraction
}

// changes background / map color based on time
export const updateColorsByTime = (nowStamp) => {
    const t = (nowStamp - global.options.time.startTime) / 86400000; // fraction of day passed (divider is ms in a day)
    const hue = 0.5; //1 - t * 0.4; // exp
    const sat = 0.6;
    const light = Math.max(0, t - (t * t) +0.3);
    const mapColor = new THREE.Color().setHSL(hue, sat, light);
    global.mapImg.color.set(mapColor);

    // global.renderer.setClearColor(mapColor)
}

// helper function for dat.gui value changes
export const updateCamera = (key, value, subKey) => {
    if(subKey) {
        global.camera[key][subKey] = value;
    } else {
        global.camera[key] = value;
    }

    global.camera.updateProjectionMatrix();
}

// helper function for dat.gui value changes
export const updateScene = (key, val) => {
    switch(key) {
        case "fog":
            global.scene.fog = new THREE.FogExp2(0x000000, val);
            break;
        case "bg":
            global.renderer.setClearColor(val)
            break;
        case "map":
            if(val) global.scene.add(global.plane)
            else global.scene.remove(global.plane)
            break;
        case "pointSize":
        case "pointAlpha":
            global.material = new THREE.PointsMaterial( {map: global.sprite, alphaTest: options.scene.pointAlpha, transparent: true } );
            global.particles = new THREE.Points( global.geometry, global.material );
            break;
        // default:
    }
}

// helper function for dat.gui value changes
export const updateControls = () => {
    global.controls.target = new THREE.Vector3(global.options.camera.x, global.options.camera.y, global.options.camera.z);
    global.controls.autoRotateSpeed = global.options.camera.autoRotate;
}

// updates debug data, like time, active buses, and the clock
let oldSecond = -1;
export const updateDebugData = (date) => {
    const seconds = date.getSeconds();
    global.debug.active = global.activeAtoms.length;
    global.options.time.date = date.getDate()
    global.options.time.hour = date.getHours()
    global.options.time.minute = date.getMinutes()
    global.options.time.second = seconds

    if(seconds !== oldSecond && global.options.time) {
        oldSecond = seconds;
        global.timeElement.innerText = clockTime(date);
    }
}

// add the animationspeed time to the live timestamp
let prevTime = new Date();
export const updateTime = () => {
    let t = global.options.time;
    const now = new Date();
    t.stamp += (now - prevTime) * global.options.anim.speedMulti;
    prevTime = now;
    const time = t.stamp;
    const date = new Date(time);

    if(time > t.endTime) {
        t.stamp = t.startTime;
        cleanUp(false);
        return updateTime();
    }

    updateDebugData(date);

    return [time, date]
}

// helper function for dat.gui, to set all sizes of particles to same size
export const updateSizes = (size) => {
    for (let i = 0; i < global.pSizes.length; i++) {
        global.pSizes[i] = size;
    }
    global.geometry.getAttribute("size").needsUpdate = true;
}

// test for finding line which is hovered over
let intersected = null;
export const updateIntersection = (clear) => {
    if(!global.options.debug.debug) return

    if(clear) {
        intersected = null;
        global.debugElement.innerText = "";
        return
    }

    global.raycaster.setFromCamera( global.mouse, global.camera );
    let intersects = global.raycaster.intersectObjects( global.routes.children );
    if ( intersects.length > 0 ) {
        if (intersected !== intersects[0].object) {
            intersected = intersects[0].object;

            if(intersected.atomId) {
                global.debugElement.innerText = intersected.atomId;
            } else {
                intersected = null;
                global.debugElement.innerText = "";
            }
        }
    }
}
