import {Plane, Raycaster, Vector2, Vector3} from 'three';

// Keep the picked world point at the drag origin as OrbitControls changes orientation.
export function installCursorOrbit(controls, routes) {
    const camera = controls.object;
    const canvas = controls.domElement;
    const raycaster = new Raycaster();
    const ground = new Plane(new Vector3(0, 0, 1), -0.1);
    const cursor = new Vector2();
    const anchor = new Vector3(), correction = new Vector3();
    let pinned = false;
    function pick(event) {
        pinned = false;
        if (event.pointerType === 'touch') return;
        const modified = event.ctrlKey || event.metaKey || event.shiftKey;
        if (!(event.button === 2 && !modified || event.button === 0 && modified)) return;
        const rect = canvas.getBoundingClientRect();
        cursor.set(2 * (event.clientX - rect.left) / rect.width - 1,
            1 - 2 * (event.clientY - rect.top) / rect.height);
        raycaster.setFromCamera(cursor, camera);
        const hit = raycaster.intersectObjects(routes.children, false)[0];
        if (hit) raycaster.ray.at(hit.distance, anchor);
        else if (!raycaster.ray.intersectPlane(ground, anchor)) return;
        pinned = true;
    }
    canvas.addEventListener('pointerdown', pick, true);
    canvas.addEventListener('wheel', () => { pinned = false; }, {capture: true, passive: true});
    controls.addEventListener('change', () => {
        if (!pinned) return;
        camera.updateMatrixWorld();
        correction.copy(anchor).project(camera);
        correction.set(cursor.x, cursor.y, correction.z).unproject(camera);
        correction.subVectors(anchor, correction);
        camera.position.add(correction);
        controls.target.add(correction);
        camera.updateMatrixWorld();
    });
    window.addEventListener('keydown', () => { pinned = false; });
}
