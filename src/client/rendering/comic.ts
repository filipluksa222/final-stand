import * as T from "three";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";

export function comicEnabled(search = globalThis.location?.search) {
  return new URLSearchParams(search).get("style") !== "classic";
}

// Use integer pixel blocks where possible. DOM overlays stay at native resolution.
export function pixelScale(height: number) {
  return Math.max(1, Math.round(height / 350));
}

// One screen pass shared by instanced enemies, survivors and scenery.
export function comicView(renderer: T.WebGLRenderer, camera: T.PerspectiveCamera) {
  const size = new T.Vector2();
  const depth = new T.DepthTexture(1, 1, T.UnsignedInt248Type);
  depth.format = T.DepthStencilFormat;
  const target = new T.WebGLRenderTarget(1, 1, {
    depthTexture: depth,
    magFilter: T.NearestFilter,
    minFilter: T.NearestFilter,
    stencilBuffer: true,
    colorSpace: T.SRGBColorSpace,
  });
  const material = new T.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      page: { value: target.texture },
      zMap: { value: depth },
      clipPlanes: { value: new T.Vector2(camera.near, camera.far) },
      size: { value: size },
    },
    vertexShader: `varying vec2 vUv;
    void main(){vUv=uv; gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: `
    varying vec2 vUv;
    uniform sampler2D page,zMap;
    uniform vec2 size,clipPlanes;
    float distanceAt(vec2 uv){
      float z=texture2D(zMap,uv).r;
      return clipPlanes.x*clipPlanes.y/mix(clipPlanes.y,clipPlanes.x,z);
    }
    void main(){
      vec2 stepUV=1./size;
      float d=distanceAt(vUv);
      // Ink the outside of silhouettes. Opposing samples suppress lines on slopes.
      vec2 left=vec2(distanceAt(vUv-vec2(stepUV.x,0.)),distanceAt(vUv-vec2(0.,stepUV.y)));
      vec2 right=vec2(distanceAt(vUv+vec2(stepUV.x,0.)),distanceAt(vUv+vec2(0.,stepUV.y)));
      vec2 edge=(2.*d-left-right)/max(d,0.1);
      float ink=smoothstep(.035,.18,max(edge.x,edge.y));
      vec3 c=linearToOutputTexel(texture2D(page,vUv)).rgb;
      // Lift moonlit surfaces before separating ink and colour bands.
      float peak=max(c.r,max(c.g,c.b));
      c+= (1.-smoothstep(.05,.64,peak))*(c*.39+vec3(.009,.025,.032));
      float y=dot(c,vec3(.299,.587,.114));
      float bands=.055+.13*smoothstep(.12,.17,y)+.17*smoothstep(.235,.285,y)
        +.18*smoothstep(.38,.435,y)+.21*smoothstep(.58,.65,y)+.24*smoothstep(.77,.85,y);
      vec3 paint=mix(c,c*bands/max(y,.065),.46);
      float warm=smoothstep(.01,.18,c.r-c.b);
      paint*=mix(vec3(.79,1.03,1.09),vec3(1.09,1.,.84),warm);
      vec2 pixel=floor(vUv*size);
      float checker=mod(pixel.x+pixel.y,2.);
      float offset=mix(-.24,.24,checker);
      vec3 steps=vec3(19.,22.,20.);
      paint=floor(paint*steps+.5+offset)/steps;
      vec3 black=vec3(.029,.031,.055);
      gl_FragColor=vec4(mix(max(paint,black),black,.96*ink),1.);
    }`,
  });
  const quad = new FullScreenQuad(material);
  return {
    draw(scene: T.Scene) {
      renderer.getDrawingBufferSize(size);
      size.divideScalar(pixelScale(size.y)).ceil();
      target.setSize(size.x, size.y);
      renderer.setRenderTarget(target);
      try {
        renderer.render(scene, camera);
      } finally {
        renderer.setRenderTarget(null);
      }
      renderer.info.autoReset = false;
      try {
        quad.render(renderer);
      } finally {
        renderer.info.autoReset = true;
      }
    },
    dispose() {
      quad.dispose();
      material.dispose();
      target.dispose();
    },
  };
}
