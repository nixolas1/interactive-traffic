import snapshot from 'virtual:timetable';

export const nationwide = location.hash !== '#ruter';
const agency = nationwide ? 'all' : 'ruter';
const osloDate = new Intl.DateTimeFormat('sv-SE', {timeZone: 'Europe/Oslo'});
const osloTime = new Intl.DateTimeFormat('en-GB', {timeZone: 'Europe/Oslo', hour: '2-digit', minute: '2-digit'});
export const clockTime = timestamp => osloTime.format(timestamp);
export const serviceDay = snapshot.day || osloDate.format(new Date());

export function serviceTime(hour, minute, nextDay = false) {
    const wallTime = Date.parse(serviceDay + 'T00:00:00Z') + ((nextDay ? 24 : 0) * 60 + hour * 60 + minute) * 60000;
    const parts = new Intl.DateTimeFormat('en', {timeZone: 'Europe/Oslo', timeZoneName: 'shortOffset'})
        .formatToParts(wallTime);
    const offset = Number(parts.find(part => part.type === 'timeZoneName').value.replace('GMT', ''));
    return wallTime - offset * 3600000;
}

export async function readTimetable(name) {
    const file = snapshot.files[agency]?.[name];
    const url = file ? import.meta.env.BASE_URL + file : '/' + name + '?agency=' + agency;
    const response = await fetch(url);
    if (!response.ok) throw new Error('Could not load ' + name + ' (' + response.status + ')');
    if (!file) return response.json();
    return new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).json();
}
