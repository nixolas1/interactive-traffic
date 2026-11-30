import {installRouteLayer} from './RouteLayer';
import {installCursorOrbit} from './cursorOrbit';
import {readTimetable, nationwide} from './helpers/timetable';
import global from "./helpers/Global";
import * as THREE from "three";
import {MapControls} from "three/addons/controls/MapControls.js";
import {initializeJourneyData, updateIntersection} from "./Updaters";
import vertexShader from "./shaders/points.vert?raw";
import fragmentShader from "./shaders/points.frag?raw";
// import lzutf8 from "lzutf8";

import {AfterimagePass} from 'three/addons/postprocessing/AfterimagePass.js'
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js'
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js'
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js'
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js'
import {FXAAShader} from 'three/addons/shaders/FXAAShader.js'

export const initThree = (mount) => {
    const height = mount.clientHeight,
          width = mount.clientWidth

    //ADD RENDERER
    global.renderer = new THREE.WebGLRenderer({antialias: true})
    global.renderer.setClearColor(global.options.scene.bg)
    global.renderer.setPixelRatio(window.devicePixelRatio);
    global.renderer.setSize(width, height)

    //ADD SCENE
    global.scene = new THREE.Scene()
    global.scene.fog = new THREE.FogExp2(0x000000, global.options.scene.fog);

    global.routes = new THREE.Scene();
    installRouteLayer(global.scene, global.routes, global.options.line);

    //ADD CAMERA
    initCamera(height, width);

    // POST PROCESSING
    initEffects(height, width)

    // MAP
    initMapBg();

    // LINE INFO ON CLICK
    initLineDebug()

    global.timeElement = document.getElementById("time");
    global.debugElement = document.getElementById("error");

    return global.renderer;
}

const initCamera = (height, width) => {
    const aspect = width / height;
    const distance = nationwide ? Math.max(900, 850 / aspect) : global.options.camera.z;
    const halfHeight = distance * Math.tan(THREE.MathUtils.degToRad(global.options.camera.fov / 2));
    // Zoom the map projection while leaving clearance above elevated routes.
    const camera = new THREE.OrthographicCamera(-halfHeight * aspect, halfHeight * aspect,
        halfHeight, -halfHeight, global.options.camera.near, distance + 3000);
    global.camera = camera;
    const points = global.options.points;
    const x = nationwide ? (17 - points.minLon - 0.5) * 2 * points.maxToX : 0;
    const y = nationwide ? (64.8 - points.minLat - 0.5) * 2 * points.maxToY : 0;
    camera.up.set(0, 0, 1);
    camera.position.set(x, y - distance * 0.00001, distance);

    const controls = new MapControls(camera, global.renderer.domElement);
    controls.target.set(x, y, 0);
    controls.minZoom = halfHeight / 2500;
    controls.maxZoom = halfHeight / 0.002;
    const updatePanSpeed = () => {
        const visibleHeight = (camera.top - camera.bottom) / camera.zoom;
        controls.panSpeed = 1.8 - 0.8 * THREE.MathUtils.smoothstep(visibleHeight, 5, 100);
    };
    controls.addEventListener('change', updatePanSpeed);
    updatePanSpeed();
    controls.enableDamping = true;
    controls.dampingFactor = 0.5;
    controls.zoomToCursor = true;
    controls.screenSpacePanning = true;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.rotateSpeed = 0.5;
    controls.zoomSpeed = 1.5;
    controls.update();
    installCursorOrbit(controls, global.routes);
    global.controls = controls;
}

const initEffects = (height, width) => {
    const hash = window.location.hash.substr(1);
    const effectType = hash ? parseInt(hash) : 0;

    if(effectType > 0) {
        global.composer = new EffectComposer(global.renderer);
        const renderPass = new RenderPass(global.scene, global.camera);
        renderPass.renderToScreen = false;
        global.composer.addPass(renderPass);
    }

    // Bloom
    if(effectType === 1 || effectType === 12) {
        global.renderer.toneMapping = THREE.ReinhardToneMapping;
        const params = {exposure: 1, bloomStrength: 1.5, bloomThreshold: 0, bloomRadius: 0};
        let bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 1.5, 0.4, 0.85);
        bloomPass.renderToScreen = true;
        bloomPass.threshold = params.bloomThreshold;
        bloomPass.strength = params.bloomStrength;
        bloomPass.radius = params.bloomRadius;
        global.composer.addPass(bloomPass);
    }

    // Afterimage
    else if(effectType === 2 || effectType === 12) {
        let afterimagePass = new AfterimagePass(0.98);
        afterimagePass.renderToScreen = true;
        global.composer.addPass( afterimagePass );
    }


    // Antialias
    else if(effectType === 3) {
        let effectFXAA = new ShaderPass(FXAAShader);
        const pixelRatio = global.renderer.getPixelRatio();
        effectFXAA.material.uniforms['resolution'].value.x = 1 / (width * pixelRatio);
        effectFXAA.material.uniforms['resolution'].value.y = 1 / (height * pixelRatio)
        effectFXAA.renderToScreen = true;
        global.composer.addPass(effectFXAA);
    }
}

const initMapBg = () => {
    global.mapImg = new THREE.MeshBasicMaterial({map: new THREE.TextureLoader().load(global.options.scene.bgImg)});
    global.mapImg.map.needsUpdate = true;

    global.plane = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), global.mapImg);
    global.plane.overdraw = true;
    if (global.options.scene.map) global.scene.add(global.plane);
}

const initLineDebug = () => {
    global.raycaster = new THREE.Raycaster();
    global.raycaster.params.Line.threshold = 0.05;
    document.addEventListener('mousedown', () => updateIntersection(false), false);
    document.addEventListener('mouseup', () => updateIntersection(true), false);
}

// set up geometries for particles. set arrays for the max limit of particles at init, so new particles arent created underway.
export const initGeometries = () => {
    global.sprite = new THREE.TextureLoader().load(global.options.points.sprite);

    let shaderMaterial = new THREE.ShaderMaterial({
        uniforms: {pixelRatio: {value: global.renderer.getPixelRatio()}, spriteTexture: {value: global.sprite}},
        vertexShader: vertexShader,
        fragmentShader: fragmentShader,
        blending: THREE.AdditiveBlending,
        depthTest: false,
        transparent: true,
        vertexColors: true
    });

    global.geometry = new THREE.BufferGeometry()

    // up this if you are going to have many points
    const len = global.options.points.maxCount;

    // init empty particle attribute arrays
    // new custom props need to be added to the points shader to have effect
    global.geometry.setAttribute('position', new THREE.Float32BufferAttribute(new Array(len * 3).fill(0), 3).setUsage(THREE.DynamicDrawUsage));
    global.geometry.setAttribute('color', new THREE.Float32BufferAttribute(new Array(len * 3).fill(255), 3).setUsage(THREE.DynamicDrawUsage));
    global.geometry.setAttribute('size', new THREE.Float32BufferAttribute(new Array(len).fill(global.options.points.size), 1).setUsage(THREE.DynamicDrawUsage));
    global.geometry.setAttribute('visible', new THREE.Float32BufferAttribute(new Array(len).fill(0), 1).setUsage(THREE.DynamicDrawUsage));

    global.particles = new THREE.Points(global.geometry, shaderMaterial);
    global.particles.renderOrder = 1; // makes particles rendered last / on top
    global.particles.frustumCulled = false;
    global.scene.add(global.particles);

    // create easily accessible global variables
    global.pPositions = global.geometry.getAttribute("position").array;
    global.pColors = global.geometry.getAttribute("color").array;
    global.pSizes = global.geometry.getAttribute("size").array;
    global.pVisibility = global.geometry.getAttribute("visible").array;

    // make global accessible on window
    window.global = global;
}

export async function getData(callback) {
    try {
        [global.stops, global.journeyData] = await Promise.all([readTimetable('stops'), readTimetable('journeys')]);
        if (!Object.keys(global.journeyData).length) throw new Error('Ingen avganger i dagens rutetabell.');
        global.renderer.domElement.classList.add('fadein');
        document.getElementById('loading').remove();
        initializeJourneyData();
        callback();
    } catch (error) {
        document.querySelector('.ri-loading__text').textContent = 'Kunne ikke laste rutetabellen. ' + error.message;
        console.error(error);
    }
}
