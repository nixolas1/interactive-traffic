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
    // Emphasize vehicles at national scale and keep city streets readable.
    float zoomScale = mix(2.0, 3.0, smoothstep(20.0, 980.0, 2.0 / projectionMatrix[1][1]));
    gl_PointSize = size * zoomScale * pixelRatio;
    gl_Position = projectionMatrix * mvPosition;
}
