import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { VRMLoaderPlugin, VRMUtils, VRMExpressionPresetName } from '@pixiv/three-vrm';

export class VRMHandler {
    constructor(containerId) {
        this.container = document.getElementById(containerId);
        this.currentVrm = null;
        this.audioContext = null;
        this.analyser = null;
        this.dataArray = null;
        this.clock = new THREE.Clock();

        this.initScene();
        this.loadVRM('./avatar.vrm');
        this.animate();
    }

    initScene() {
        this.scene = new THREE.Scene();
        this.camera = new THREE.PerspectiveCamera(30, window.innerWidth / window.innerHeight, 0.1, 20.0);
        // Move camera closer and slightly up for a chest-up portrait shot
        this.camera.position.set(0.0, 1.45, 0.8);

        this.renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.setPixelRatio(window.devicePixelRatio);
        this.container.appendChild(this.renderer.domElement);

        const light = new THREE.DirectionalLight(0xffffff, Math.PI);
        light.position.set(1.0, 1.0, 1.0).normalize();
        this.scene.add(light);

        this.controls = new OrbitControls(this.camera, this.renderer.domElement);
        this.controls.screenSpacePanning = true;
        this.controls.target.set(0.0, 1.45, 0.0); // Focus on face
        // Restrict orbit controls so user can't zoom out too much, matching fixed layout
        this.controls.minDistance = 0.4;
        this.controls.maxDistance = 1.2;
        this.controls.maxPolarAngle = Math.PI / 2 + 0.1; // Restrict looking from too far below
        this.controls.update();

        window.addEventListener('resize', this.onWindowResize.bind(this));
    }

    loadVRM(url) {
        const loader = new GLTFLoader();
        loader.crossOrigin = 'anonymous';
        loader.register((parser) => new VRMLoaderPlugin(parser));

        loader.load(url, (gltf) => {
            const vrm = gltf.userData.vrm;

            // Unload existing VRM
            if (this.currentVrm) {
                this.scene.remove(this.currentVrm.scene);
                VRMUtils.deepDispose(this.currentVrm.scene);
            }

            VRMUtils.removeUnnecessaryVertices(gltf.scene);
            VRMUtils.removeUnnecessaryJoints(gltf.scene);

            // Rotate VRM 180 degrees if backward (depends on model origin)
            vrm.scene.rotation.y = Math.PI;

            // Rest arms into an A-pose instead of T-pose
            if (vrm.humanoid) {
                // Approximate 60 degrees down for relaxed posture
                const leftUpperArm = vrm.humanoid.getNormalizedBoneNode('leftUpperArm');
                if (leftUpperArm) leftUpperArm.rotation.z = 1.0;

                const rightUpperArm = vrm.humanoid.getNormalizedBoneNode('rightUpperArm');
                if (rightUpperArm) rightUpperArm.rotation.z = -1.0;
            }

            // Apply a default friendly smile expression
            if (vrm.expressionManager) {
                // Supports both VRM 0.0 "joy" and VRM 1.0 "happy" presets
                vrm.expressionManager.setValue('happy', 0.5);
                vrm.expressionManager.setValue('joy', 0.5);
            }

            this.scene.add(vrm.scene);
            this.currentVrm = vrm;

        }, (progress) => {
            console.log('Loading model...', 100.0 * (progress.loaded / progress.total), '%');
        }, (error) => {
            console.error('Failed to load VRM:', error);
        });
    }

    onWindowResize() {
        this.camera.aspect = window.innerWidth / window.innerHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(window.innerWidth, window.innerHeight);
    }

    setupAudioLipSync(audioContext, sourceNode) {
        this.audioContext = audioContext;
        this.analyser = this.audioContext.createAnalyser();
        this.analyser.fftSize = 256;
        sourceNode.connect(this.analyser);
        this.dataArray = new Uint8Array(this.analyser.frequencyBinCount);
    }

    updateLipSync() {
        if (!this.currentVrm || !this.analyser) return;

        this.analyser.getByteFrequencyData(this.dataArray);

        // Simple heuristic: average the frequency bins to estimate volume
        let sum = 0;
        for (let i = 0; i < this.dataArray.length; i++) {
            sum += this.dataArray[i];
        }
        const average = sum / this.dataArray.length;

        // Map average volume (0-255) to a 0-1 blendshape weight
        const volumeThreshold = 10;
        let weight = Math.max(0, (average - volumeThreshold) / 50.0);
        weight = Math.min(1.0, weight); // Cap at 1.0

        // Apply mouth 'A' shape depending on volume
        this.currentVrm.expressionManager.setValue(VRMExpressionPresetName.Aa, weight);
    }

    animate() {
        requestAnimationFrame(this.animate.bind(this));

        const deltaTime = this.clock.getDelta();
        const elapsedTime = this.clock.getElapsedTime();

        if (this.currentVrm) {
            this.currentVrm.update(deltaTime);
            this.updateLipSync();

            // Idle breathing animation
            const breathing = Math.sin(elapsedTime * 1.5) * 0.005;
            this.currentVrm.scene.position.y = breathing;

            // Random/Procedural Blinking
            // Math.sin creates a wave; threshold it so they only blink tightly at peaks
            const blinkVal = Math.max(0, Math.sin(elapsedTime * 3) - 0.95) * 20;
            this.currentVrm.expressionManager.setValue(VRMExpressionPresetName.Blink, Math.min(1.0, blinkVal));
        }

        this.renderer.render(this.scene, this.camera);
    }
}
