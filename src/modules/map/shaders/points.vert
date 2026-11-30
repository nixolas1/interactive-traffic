// vertice shader for point particles

attribute float size;
uniform float pixelRatio;
varying vec3 vColor;
attribute float visible;
varying float vVisible;

void main() {
    // sets props based on geometry properties
    vColor = color;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    vVisible = visible;
    // Interpolate across zoom levels (each doubling of map scale counts equally).
    float span = 2.0 / projectionMatrix[1][1];
    float country = smoothstep(log2(12.0), log2(1039.0), log2(span));
    gl_PointSize = size * mix(1.0, 0.3, country) * pixelRatio;
    gl_Position = projectionMatrix * mvPosition;
}
