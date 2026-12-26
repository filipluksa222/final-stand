import * as T from "three";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";

export function comicEnabled(search = globalThis.location?.search) {
  return new URLSearchParams(search).get("style") !== "classic";
}

// One screen pass shared by instanced enemies, survivors and scenery.
export function comicView(renderer: T.WebGLRenderer, camera: T.PerspectiveCamera) {
  const size = new T.Vector2();
  const depth = new T.DepthTexture(1, 1, T.UnsignedInt248Type);
  depth.format = T.DepthStencilFormat;
  const target = new T.WebGLRenderTarget(1, 1, {
    depthTexture: depth,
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
      vec2 stepUV=vec2(max(1.6,size.y/480.))/size;
      float d=distanceAt(vUv);
      // Ink the outside of silhouettes. Opposing samples suppress lines on slopes.
      vec2 left=vec2(distanceAt(vUv-vec2(stepUV.x,0.)),distanceAt(vUv-vec2(0.,stepUV.y)));
      vec2 right=vec2(distanceAt(vUv+vec2(stepUV.x,0.)),distanceAt(vUv+vec2(0.,stepUV.y)));
      vec2 edge=(2.*d-left-right)/max(d,0.1);
      float ink=smoothstep(.035,.18,max(edge.x,edge.y));
      vec3 c=linearToOutputTexel(texture2D(page,vUv)).rgb;
      // Lift moonlit surfaces before separating ink and colour bands.
      float peak=max(c.r,max(c.g,c.b));
      c+= (1.-smoothstep(.01,.32,peak))*(c*1.35+vec3(.012,.036,.042));
      float y=dot(c,vec3(.299,.587,.114));
      float bands=.055+.13*smoothstep(.12,.17,y)+.17*smoothstep(.235,.285,y)
        +.18*smoothstep(.38,.435,y)+.21*smoothstep(.58,.65,y)+.24*smoothstep(.77,.85,y);
      vec3 paint=mix(c,c*bands/max(y,.065),.62);
      float warm=smoothstep(.01,.18,c.r-c.b);
      paint*=mix(vec3(.79,1.03,1.09),vec3(1.09,1.,.84),warm);
      vec2 grid=fract(mat2(.8,.6,-.6,.8)*gl_FragCoord.xy/max(4.,size.y/210.))-.5;
      float dots=(1.-smoothstep(.12,.33,length(grid)))*(1.-smoothstep(.3,.62,y));
      float hatch=1.-smoothstep(.05,.21,abs(fract((gl_FragCoord.x+.58*gl_FragCoord.y)/6.)-.5));
      hatch*=smoothstep(.08,.15,y)*(1.-smoothstep(.20,.29,y));
      vec3 black=vec3(.025,.022,.04);
      gl_FragColor=vec4(mix(paint,black,max(.94*ink,.34*dots+.27*hatch)),1.);
    }`,
  });
  const quad = new FullScreenQuad(material);
  return {
    draw(scene: T.Scene) {
      renderer.getDrawingBufferSize(size);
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
