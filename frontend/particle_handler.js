import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export class ParticleHandler {
    constructor(containerId) {
        this.container = document.getElementById(containerId);
        this.audioContext = null;
        this.analyser = null;
        this.dataArray = null;
        this.clock = new THREE.Clock();

        this.initScene();
        this.createParticles();
        this.animate();
    }

    initScene() {
        this.scene = new THREE.Scene();

        // Setup camera
        this.camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 100);
        this.camera.position.set(0, 0, 5);

        // Setup renderer
        this.renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.setPixelRatio(window.devicePixelRatio);
        this.renderer.setClearColor(0x000000, 0); // Ensure fully transparent canvas background
        this.container.appendChild(this.renderer.domElement);

        // Setup controls
        this.controls = new OrbitControls(this.camera, this.renderer.domElement);
        this.controls.enableDamping = true;
        this.controls.dampingFactor = 0.05;
        this.controls.enableZoom = false; // Disable zoom to keep UI consistent
        this.controls.enablePan = false;

        window.addEventListener('resize', this.onWindowResize.bind(this));
    }

    createParticles() {
        const particleCount = 3000;
        const geometry = new THREE.BufferGeometry();
        const positions = new Float32Array(particleCount * 3);
        const colors = new Float32Array(particleCount * 3);
        const sizes = new Float32Array(particleCount);

        const color1 = new THREE.Color(0x00e5ff); // Cyan
        const color2 = new THREE.Color(0xd500f9); // Magenta

        for (let i = 0; i < particleCount; i++) {
            // Spherical distribution
            const theta = Math.random() * Math.PI * 2;
            const phi = Math.acos((Math.random() * 2) - 1);
            const radius = 1.5 + (Math.random() * 0.2); // slight thickness to the shell

            const x = radius * Math.sin(phi) * Math.cos(theta);
            const y = radius * Math.sin(phi) * Math.sin(theta);
            const z = radius * Math.cos(phi);

            positions[i * 3] = x;
            positions[i * 3 + 1] = y;
            positions[i * 3 + 2] = z;

            // Interpolate colors between cyan and magenta based on position
            const mixedColor = color1.clone().lerp(color2, Math.random());
            colors[i * 3] = mixedColor.r;
            colors[i * 3 + 1] = mixedColor.g;
            colors[i * 3 + 2] = mixedColor.b;

            sizes[i] = Math.random() * 2.0;
        }

        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        geometry.setAttribute('size', new THREE.BufferAttribute(sizes, 1));

        // Shader Material to handle sizes properly
        const material = new THREE.PointsMaterial({
            size: 0.03,
            vertexColors: true,
            blending: THREE.AdditiveBlending,
            transparent: true,
            opacity: 0.8,
            depthWrite: false
        });

        this.particleSystem = new THREE.Points(geometry, material);
        this.scene.add(this.particleSystem);

        // Only particles, no black inner core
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

    stopAudioLipSync() {
        if (this.analyser) {
            this.analyser.disconnect();
            this.analyser = null;
        }
        this.dataArray = null;
    }

    updateAudioVisuals() {
        if (!this.analyser) {
            // Idle gentle animation if no audio
            this.particleSystem.scale.setScalar(1.0);
            return;
        }

        this.analyser.getByteFrequencyData(this.dataArray);

        // Calculate average volume
        let sum = 0;
        for (let i = 0; i < this.dataArray.length; i++) {
            sum += this.dataArray[i];
        }
        const average = sum / this.dataArray.length;

        // Scale the particle system based on audio volume
        // Base scale 1.0, increases up to ~1.4 for loud sounds
        const scale = 1.0 + (average / 255.0) * 0.5;

        // Smooth scaling (lerp)
        this.particleSystem.scale.lerp(new THREE.Vector3(scale, scale, scale), 0.2);

        // Rotate slightly faster when loud
        this.particleSystem.rotation.y += (average / 255.0) * 0.02;
    }

    animate() {
        requestAnimationFrame(this.animate.bind(this));

        const deltaTime = this.clock.getDelta();
        const elapsedTime = this.clock.getElapsedTime();

        // Base Idle Rotation
        if (this.particleSystem) {
            this.particleSystem.rotation.y += 0.002;
            this.particleSystem.rotation.x = Math.sin(elapsedTime * 0.5) * 0.1;

            // Subtle idle breathing pulse
            const idleScale = 1.0 + Math.sin(elapsedTime * 2) * 0.02;
            if (!this.analyser) {
                this.particleSystem.scale.setScalar(idleScale);
            }
        }

        this.updateAudioVisuals();
        this.controls.update();
        this.renderer.render(this.scene, this.camera);
    }
}
