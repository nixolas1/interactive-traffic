import {CatmullRomCurve3, Color, Vector3} from "three";
import {Line2} from 'three/addons/lines/Line2.js';
import {LineGeometry} from 'three/addons/lines/LineGeometry.js';
import {LineMaterial} from 'three/addons/lines/LineMaterial.js';
import global from './helpers/Global'
import {Atom} from "./helpers/Atom";


// converts list of stop ids to a Three.js line based on the stop's coordinates
export const lineFromStops = (stops, color, id) => {
    let vectors = [];
    for (const stop of stops) {
        const point = pointFromStop(stop);
        vectors.push( new Vector3(point[0],point[1],point[2]) );
    }

    const spline = new CatmullRomCurve3(vectors)
    const points = spline.getPoints(stops.length * global.options.line.detail)
    const geometry = new LineGeometry().setPositions(points.flatMap(p => [p.x, p.y, p.z]));
    const style = global.options.line;
    const lineColor = style.random ? new Color(Math.random() * 0xffffff)
        : style.custom ? new Color(style.customColor) : new Color(...color);
    const material = new LineMaterial({color: lineColor.getHex(), linewidth: style.width,
        opacity: style.opacity, transparent: true});
    const line = new Line2(geometry, material);

    line["spline"] = spline;
    line["atomId"] = id;
    // line["length"] = spline.getLength()

    return line
}

// convert a stop id to a position on the map, using simple math. Proper calculation would be trigonometry based lat/lon calcs.
const pointFromStop = (stopId) => {
    const stop = global.stops[stopId],
        calc = global.options.points,
        doubleToX = calc.maxToX * 2,
        doubleToY = calc.maxToY * 2,

        y = (stop.lat - calc.minLat) * doubleToY - calc.maxToY,
        x = (stop.lon - calc.minLon) * doubleToX - calc.maxToX,
        meters = global.options.line.elevation ? global.elevations?.[stopId] : 0,
        z = 0.1 + (meters ?? 0) * global.options.line.heightScale / 1200;

    return [x, y, z];
}

// take a journey from datasource and convert it to a particle object / Atom
export const convertJourneyToAtom = (journey, id) => {
    const color = vehicleTypeToRGBColor(journey.vehicleType, journey.route);

    return new Atom(
        lineFromStops(journey.stops, color, id),
        journey.startTime,
        journey.endTime,
        journey.vehicleType,
        -1,
        color,
        journey.stops.length,
    );
}

// helper for rgb color of vehicle type
const vehicleTypeToRGBColor = (type, route) => {
    const color = vehicleTypeToColor(type, route)
    return [color.r, color.g, color.b]
}

// get the color of a transport type. defined in options.typeColors
const vehicleTypeToColor = (type, route) => {
    if(!type)
        type = 0;

    if (global.options.line.regionalColored && type === 700 && Number(route) >= 100 && Number(route) <= 1000) {
        type = 701;
    }

    if(!global.options.typeColors.hasOwnProperty(type.toString())) {
        console.warn("<<<<<<<<<<<<<<<<<< unknown vehicle type" + type.toString())
        return new Color(0x000000)
    }
    return global.options.typeColors[type.toString()];
}

