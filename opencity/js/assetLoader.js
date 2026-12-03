import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
const decoder=new DRACOLoader().setDecoderPath(new URL('../vendor/three-r170/draco/',import.meta.url).href);
const loader=new GLTFLoader().setDRACOLoader(decoder);
export const loadAsset=url=>loader.loadAsync(url);
