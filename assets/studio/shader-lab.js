const lab = document.querySelector('.page[data-p=lab]');
if (lab) {
  const section = document.createElement('section');
  section.id = 'shader-lab';
  section.className = 'shader-lab';
  section.innerHTML = `<div><p class="cinema-label">PAVANP Lab</p><h2>Light at play.</h2>
    <p>Shape an interference field with colour and distortion. Drag across the surface or use the sliders to move the light.</p>
    <button type="button" class="cta" data-shader-start>Enable shader</button><p role="status" data-shader-status></p></div>
    <div><canvas aria-hidden="true" width="640" height="400"></canvas>
     <div class="shader-controls" hidden><label>Light X <input name="x" type="range" min="0" max="100" value="54"></label>
     <label>Light Y <input name="y" type="range" min="0" max="100" value="43"></label>
     <label>Distortion <input name="warp" type="range" min="1" max="100" value="44"></label>
     <label>Hue <input name="hue" type="range" min="0" max="100" value="6"></label></div></div>`;
  lab.append(section);
  const canvas = section.querySelector('canvas');
  const button = section.querySelector('button');
  const controls = section.querySelector('.shader-controls');
  const status = section.querySelector('[data-shader-status]');
  const settings = Object.fromEntries([...controls.querySelectorAll('input')].map(input => [input.name,input]));
  let gl, program, attributes, frame = 0, visible = false;
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) schedule();
  });
  observer.observe(canvas);

  function shader(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error('Shader unavailable');
    return shader;
  }
  function init() {
    gl = canvas.getContext('webgl', { alpha:false, antialias:false, depth:false, powerPreference:'low-power' });
    if (!gl) throw Error('WebGL is unavailable');
    program = gl.createProgram();
    gl.attachShader(program, shader(gl.VERTEX_SHADER, 'attribute vec2 p; void main(){gl_Position=vec4(p,0.,1.);}'));
    gl.attachShader(program, shader(gl.FRAGMENT_SHADER, `
      precision mediump float;
      uniform vec2 resolution, light;
      uniform float warp, hue;
      void main() {
        vec2 p = (gl_FragCoord.xy - resolution*.5)/resolution.y;
        vec2 q = p - (light-.5)*vec2(resolution.x/resolution.y,1.);
        float r = length(q), a = atan(q.y,q.x+.0001);
        float k = sin(r*19. - a*3. + sin(q.y*11.)*warp*2.8);
        float v = cos(q.x*22. + cos(q.y*13. + k*warp*4.));
        float silk = pow(.5+.5*cos((k+v)*5.),6.)*(.38+.62*exp(-r*2.));
        vec3 palette = .55+.43*cos(6.283*(vec3(0.,.13,.31)+hue+r*.24));
        vec3 col = palette*(silk*.86+exp(-r*4.)*.44) + vec3(.035,.019,.028);
        gl_FragColor = vec4(col,1.);
      }`));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error('Shader unavailable');
    gl.useProgram(program);
    const quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, 'p');
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    attributes = Object.fromEntries(['resolution','light','warp','hue'].map(name => [name,gl.getUniformLocation(program,name)]));
  }
  function schedule() {
    if (!attributes || frame || !visible || document.hidden || document.body.classList.contains('pp-nogl') || document.documentElement.dataset.studioWebgl === 'off') return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const width = Math.min(960, Math.max(1, Math.floor(canvas.clientWidth)));
      const height = Math.max(1, Math.floor(width / 1.6));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      gl.viewport(0,0,width,height);
      gl.uniform2f(attributes.resolution,width,height);
      gl.uniform2f(attributes.light,settings.x.value / 100,1 - settings.y.value / 100);
      gl.uniform1f(attributes.warp,settings.warp.value / 100);
      gl.uniform1f(attributes.hue,settings.hue.value / 100);
      gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
    });
  }
  button.onclick = () => {
    if (document.body.classList.contains('pp-nogl') || document.documentElement.dataset.studioWebgl === 'off') {
      status.textContent = '3D effects are switched off in Settings.';
      return;
    }
    try {
      if (!attributes) init();
      controls.hidden = false;
      button.hidden = true;
      canvas.dataset.active = 'yes';
      status.textContent = 'Shader active.';
      controls.querySelector('input').focus();
      schedule();
    } catch {
      status.textContent = 'WebGL is unavailable on this device.';
    }
  };
  controls.oninput = schedule;
  canvas.addEventListener('pointerdown', event => {
    if (!attributes) return;
    canvas.setPointerCapture(event.pointerId);
    moveLight(event);
  });
  canvas.addEventListener('pointermove', event => {
    if (canvas.hasPointerCapture(event.pointerId)) moveLight(event);
  });
  function moveLight(event) {
    const bounds = canvas.getBoundingClientRect();
    settings.x.value = 100 * (event.clientX - bounds.left) / bounds.width;
    settings.y.value = 100 * (event.clientY - bounds.top) / bounds.height;
    schedule();
  }
  new ResizeObserver(schedule).observe(canvas);
  document.addEventListener('visibilitychange', schedule);
  canvas.addEventListener('webglcontextlost', () => {
    attributes = null;
    controls.hidden = true;
    button.hidden = false;
    delete canvas.dataset.active;
    status.textContent = 'The graphics context stopped. Enable it again after reloading the page.';
    button.disabled = true;
  });
}
