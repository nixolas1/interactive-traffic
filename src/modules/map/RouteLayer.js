import * as THREE from 'three';

// Composite the route network once. Joins, bends and shared segments then
// receive the same opacity as the middle of a straight segment.
export function installRouteLayer(mainScene, routes, options) {
    const target = new THREE.WebGLRenderTarget(1, 1, {samples: 4});
    const material = new THREE.ShaderMaterial({
        transparent: true, depthTest: false, depthWrite: false,
        uniforms: {routes: {value: target.texture}, opacity: {value: options.opacity}},
        vertexShader: `varying vec2 texCoord;
            void main() { texCoord = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
        fragmentShader: `uniform sampler2D routes;
            uniform float opacity;
            varying vec2 texCoord;
            void main() {
                vec4 sampleColor = texture2D(routes, texCoord);
                if (sampleColor.a == 0.) discard;
                gl_FragColor = vec4(sampleColor.rgb / sampleColor.a, sampleColor.a * opacity);
                #include <colorspace_fragment>
            }`
    });
    const overlay = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
    overlay.frustumCulled = false;
    overlay.renderOrder = -1;
    mainScene.add(overlay);
    const size = new THREE.Vector2();
    const previousColor = new THREE.Color();
    mainScene.onBeforeRender = (renderer, scene, camera) => {
        const previousTarget = renderer.getRenderTarget();
        renderer.getDrawingBufferSize(size);
        target.setSize(size.x, size.y);
        const alpha = renderer.getClearAlpha();
        renderer.getClearColor(previousColor);
        const autoClear = renderer.autoClear;
        renderer.setRenderTarget(target);
        renderer.setClearColor(0, 0);
        renderer.autoClear = true;
        routes.fog = scene.fog;
        renderer.render(routes, camera);
        renderer.autoClear = autoClear;
        renderer.setRenderTarget(previousTarget);
        renderer.setClearColor(previousColor, alpha);
        material.uniforms.opacity.value = options.opacity;
    };
}
