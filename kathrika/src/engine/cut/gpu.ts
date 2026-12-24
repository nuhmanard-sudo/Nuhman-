/** The graphics chip as the engine for net.ts, with only the steps the networks take. */
import { env, type KernelConfig } from '@tensorflow/tfjs-core';
import { MathBackendWebGL } from '@tensorflow/tfjs-backend-webgl/dist/backend_webgl';
import { setWebGLContext } from '@tensorflow/tfjs-backend-webgl/dist/canvas_util';
import { addConfig } from '@tensorflow/tfjs-backend-webgl/dist/kernels/Add';
import { castConfig } from '@tensorflow/tfjs-backend-webgl/dist/kernels/Cast';
import { concatConfig } from '@tensorflow/tfjs-backend-webgl/dist/kernels/Concat';
import { conv2DBackpropInputConfig } from '@tensorflow/tfjs-backend-webgl/dist/kernels/Conv2DBackpropInput';
import { fusedConv2DConfig } from '@tensorflow/tfjs-backend-webgl/dist/kernels/FusedConv2D';
import { fusedDepthwiseConv2DConfig } from '@tensorflow/tfjs-backend-webgl/dist/kernels/FusedDepthwiseConv2D';
import { identityConfig } from '@tensorflow/tfjs-backend-webgl/dist/kernels/Identity';
import { maxPoolConfig } from '@tensorflow/tfjs-backend-webgl/dist/kernels/MaxPool';
import { meanConfig } from '@tensorflow/tfjs-backend-webgl/dist/kernels/Mean';
import { multiplyConfig } from '@tensorflow/tfjs-backend-webgl/dist/kernels/Multiply';
import { reluConfig } from '@tensorflow/tfjs-backend-webgl/dist/kernels/Relu';
import { relu6Config } from '@tensorflow/tfjs-backend-webgl/dist/kernels/Relu6';
import { reshapeConfig } from '@tensorflow/tfjs-backend-webgl/dist/kernels/Reshape';
import { resizeBilinearConfig } from '@tensorflow/tfjs-backend-webgl/dist/kernels/ResizeBilinear';
import { sigmoidConfig } from '@tensorflow/tfjs-backend-webgl/dist/kernels/Sigmoid';

let gl: WebGL2RenderingContext | null | undefined;
/** Its own drawing area. In a worker of Safari the engine could not make one for itself. */
function area(): WebGL2RenderingContext | null {
  if (gl === undefined) {
    const c = typeof document === 'undefined' ? new OffscreenCanvas(1, 1) : document.createElement('canvas');
    gl = c.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: false, preserveDrawingBuffer: false }) as WebGL2RenderingContext | null;
  }
  return gl;
}
/** The phone took the chip away, as it may after another app was open or when memory is short. */
export const lost = (): boolean => !!gl?.isContextLost();
/** False where a graphics chip is only imitated by the processor. */
export function chip(): boolean {
  const g = area(), i = g?.getExtension('WEBGL_debug_renderer_info');
  return !!g && !/swiftshader|llvmpipe|softpipe|software|basic render/i.test(String(g.getParameter(i ? i.UNMASKED_RENDERER_WEBGL : g.RENDERER)));
}
export function make() {
  const g = area();
  if (!g) throw new Error('no graphics');
  setWebGLContext(2, g);
  env().set('WEBGL_DELETE_TEXTURE_THRESHOLD', 160e6); // else it keeps everything it ever used
  return new MathBackendWebGL();
}
export const kernels = [addConfig, castConfig, concatConfig, conv2DBackpropInputConfig, fusedConv2DConfig, fusedDepthwiseConv2DConfig, identityConfig, maxPoolConfig, meanConfig, multiplyConfig, reluConfig, relu6Config, reshapeConfig, resizeBilinearConfig, sigmoidConfig] as KernelConfig[];
