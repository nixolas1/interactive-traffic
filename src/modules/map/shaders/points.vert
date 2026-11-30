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
    // Allow a little growth from country to street level while keeping routes legible.
    float zoomScale = clamp(pow(900.0 / max(1.0, -mvPosition.z), 0.12), 1.0, 1.6);
    gl_PointSize = size * zoomScale * pixelRatio;
    gl_Position = projectionMatrix * mvPosition;
}
