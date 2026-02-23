import { ParticleHandler } from './particle_handler.js';

// Initialize the 3D Particle AI Handler
const avatarHandler = new ParticleHandler('canvas-container');

// DOM Elements
const recordBtn = document.getElementById('recordBtn');
const imageInput = document.getElementById('imageInput');
const statusText = document.getElementById('statusText');
const userText = document.getElementById('userText');
const doctorText = document.getElementById('doctorText');
const clearBtn = document.getElementById('clearBtn');

// New DOM Elements for Text Mode
const voiceModeBtn = document.getElementById('voiceModeBtn');
const textModeBtn = document.getElementById('textModeBtn');
const textInputContainer = document.getElementById('textInputContainer');
const textInputField = document.getElementById('textInputField');
const sendTextBtn = document.getElementById('sendTextBtn');

// Session state
let sessionId = Date.now().toString();
let isVoiceMode = true;

// Mode Toggle Logic
voiceModeBtn.addEventListener('click', () => {
    isVoiceMode = true;
    voiceModeBtn.classList.add('active');
    textModeBtn.classList.remove('active');
    recordBtn.style.display = 'flex';
    textInputContainer.style.display = 'none';
});

textModeBtn.addEventListener('click', () => {
    isVoiceMode = false;
    textModeBtn.classList.add('active');
    voiceModeBtn.classList.remove('active');
    recordBtn.style.display = 'none';
    textInputContainer.style.display = 'flex';
});

// Reset Form Logic
clearBtn.addEventListener('click', () => {
    imageInput.value = "";
    userText.innerText = "Waiting for input...";
    doctorText.innerText = "Standing by for analysis...";
    statusText.innerText = "Session reset. Ready.";
    textInputField.value = ""; // clear text input
    sessionId = Date.now().toString(); // Start a new session
});

// Audio variables
let mediaRecorder;
let audioChunks = [];
let micStream = null;
let micAudioContext = null;

// Base API URL
// In production, configure to your server address
const API_BASE = "http://127.0.0.1:8000/api";

// Setup Microphone On Load
navigator.mediaDevices.getUserMedia({ audio: true })
    .then(stream => {
        micStream = stream;
        mediaRecorder = new MediaRecorder(stream);

        mediaRecorder.addEventListener("dataavailable", event => {
            audioChunks.push(event.data);
        });

        mediaRecorder.addEventListener("stop", () => {
            const audioBlob = new Blob(audioChunks, { type: 'audio/webm' });
            audioChunks = []; // reset
            processInteraction(audioBlob);
        });
    })
    .catch(error => {
        console.error("Microphone access denied:", error);
        if (isVoiceMode) {
            statusText.innerText = "Error: Microphone access is required for Voice Mode.";
        }
    });

// Silence Detection Variables
let silenceTimeout = null;
let silenceAnalyser = null;
let silenceDataArray = null;
let isDetectingSilence = false;

// Event Listeners for Record Button (Voice Mode)
recordBtn.addEventListener('click', (e) => {
    e.preventDefault();
    if (mediaRecorder.state === 'inactive') {
        startRecording();
    } else if (mediaRecorder.state === 'recording') {
        stopRecording();
    }
});

function detectSilence() {
    if (!isDetectingSilence || !silenceAnalyser) return;

    silenceAnalyser.getByteFrequencyData(silenceDataArray);

    let sum = 0;
    for (let i = 0; i < silenceDataArray.length; i++) {
        sum += silenceDataArray[i];
    }
    const average = sum / silenceDataArray.length;

    // Threshold for silence. Adjusting to a low value.
    if (average > 5) {
        // Voice detected, reset silence timeout
        if (silenceTimeout) {
            clearTimeout(silenceTimeout);
            silenceTimeout = null;
        }
    } else {
        // Silence detected
        if (!silenceTimeout) {
            // Wait 2.5 seconds of continuous silence before stopping
            silenceTimeout = setTimeout(() => {
                if (mediaRecorder && mediaRecorder.state === 'recording') {
                    console.log("Silence detected, Auto-stopping recording");
                    stopRecording();
                }
            }, 2500);
        }
    }

    requestAnimationFrame(detectSilence);
}

function startRecording() {
    if (mediaRecorder.state === 'inactive') {
        recordBtn.innerHTML = '<span style="font-size: 32px;">🎙️</span><span>Listening...</span>';
        recordBtn.classList.add('recording');
        statusText.innerText = "Listening... (tap again or stop speaking to end)";

        // Connect mic to visualizer
        if (!micAudioContext) {
            micAudioContext = new (window.AudioContext || window.webkitAudioContext)();
        }
        if (micAudioContext.state === 'suspended') micAudioContext.resume();
        const sourceNode = micAudioContext.createMediaStreamSource(micStream);

        // Setup visualizer in handler
        avatarHandler.setupAudioLipSync(micAudioContext, sourceNode);

        // Setup our own analyser for silence detection
        silenceAnalyser = micAudioContext.createAnalyser();
        silenceAnalyser.fftSize = 256;
        sourceNode.connect(silenceAnalyser);
        silenceDataArray = new Uint8Array(silenceAnalyser.frequencyBinCount);

        isDetectingSilence = true;
        if (silenceTimeout) clearTimeout(silenceTimeout);
        silenceTimeout = null;
        detectSilence();

        mediaRecorder.start();
    }
}

function stopRecording() {
    if (mediaRecorder.state === 'recording') {
        recordBtn.innerHTML = '<span style="font-size: 32px;">⚙️</span><span>Processing...</span>';
        recordBtn.classList.remove('recording');
        statusText.innerText = "Sending audio to the Doctor...";

        // Stop lip sync visualizer
        avatarHandler.stopAudioLipSync();

        // Stop silence detection
        isDetectingSilence = false;
        if (silenceTimeout) {
            clearTimeout(silenceTimeout);
            silenceTimeout = null;
        }
        if (silenceAnalyser) {
            silenceAnalyser.disconnect();
            silenceAnalyser = null;
        }

        mediaRecorder.stop();
    }
}

// Event Listener for Send Text Button
sendTextBtn.addEventListener('click', () => {
    const text = textInputField.value.trim();
    if (text) {
        processTextInteraction(text);
    }
});

textInputField.addEventListener('keypress', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendTextBtn.click();
    }
});

// Process the entire STT -> LLM -> TTS flow (Voice Mode)
async function processInteraction(audioBlob) {
    try {
        recordBtn.disabled = true;

        // 1. Speech to Text
        const sttFormData = new FormData();
        sttFormData.append('audio', audioBlob, 'mic.webm');
        const sttRes = await fetch(`${API_BASE}/stt`, { method: 'POST', body: sttFormData });
        if (!sttRes.ok) throw new Error(`STT API failed with status ${sttRes.status}`);
        const sttData = await sttRes.json();

        const userTranscription = sttData.text;
        statusText.innerText = `Analyzing input...`;
        userText.innerText = `"${userTranscription}"`;

        // 2 & 3 & 4. Chat -> TTS -> Play
        await handleChatAndAudio(userTranscription);

    } catch (e) {
        console.error(e);
        statusText.innerText = "An error occurred. Check the console.";
        recordBtn.innerHTML = '<span style="font-size: 32px;">💬</span><span>AIBT</span>';
        recordBtn.disabled = false;
    }
}

// Process Text-only flow (Text Mode)
async function processTextInteraction(text) {
    try {
        sendTextBtn.disabled = true;
        textInputField.disabled = true;

        statusText.innerText = `Analyzing input...`;
        userText.innerText = `"${text}"`;

        // 2 & 3 & 4. Chat -> TTS -> Play
        await handleChatAndAudio(text);

    } catch (e) {
        console.error(e);
        statusText.innerText = "An error occurred. Check the console.";
        sendTextBtn.disabled = false;
        textInputField.disabled = false;
    }
}

// Reusable function for Chat -> TTS -> Playback
async function handleChatAndAudio(userTranscription) {
    // 2. Chat (Multimodal)
    const chatFormData = new FormData();
    chatFormData.append('text', userTranscription);
    chatFormData.append('session_id', sessionId);

    // Handle optional image
    if (imageInput.files.length > 0) {
        chatFormData.append('image', imageInput.files[0], imageInput.files[0].name);
    }

    const chatRes = await fetch(`${API_BASE}/chat`, { method: 'POST', body: chatFormData });
    if (!chatRes.ok) throw new Error(`Chat API failed with status ${chatRes.status}`);
    const chatData = await chatRes.json();
    const doctorResponseText = chatData.response;

    doctorText.innerText = doctorResponseText;

    if (isVoiceMode) {
        statusText.innerText = `Generating audio...`;

        // 3. Text to Speech
        const ttsFormData = new FormData();
        ttsFormData.append('text', doctorResponseText);

        const ttsRes = await fetch(`${API_BASE}/tts`, { method: 'POST', body: ttsFormData });
        if (!ttsRes.ok) throw new Error(`TTS API failed with status ${ttsRes.status}`);
        const audioBlobResp = await ttsRes.blob();

        // 4. Play Audio with Lip Sync
        playAvatarAudio(audioBlobResp, doctorResponseText);
    } else {
        // Text mode - Skip Voice Generation
        statusText.innerText = "System Ready.";
        sendTextBtn.disabled = false;
        textInputField.disabled = false;
        textInputField.value = ''; // clear input for next message
        textInputField.focus();
    }
}

// Set up the Web Audio API to play the response MP3 and drive the VRM
function playAvatarAudio(blob, text) {
    statusText.innerText = `Speaking...`;

    const audioUrl = URL.createObjectURL(blob);
    const audioContext = new (window.AudioContext || window.webkitAudioContext)();

    // Instead of <audio>, we use AudioContext for analysis
    const sourceNode = audioContext.createBufferSource();

    fetch(audioUrl)
        .then(response => response.arrayBuffer())
        .then(arrayBuffer => audioContext.decodeAudioData(arrayBuffer))
        .then(audioBuffer => {
            sourceNode.buffer = audioBuffer;

            // Route source to destination (speakers) AND to Analyzer (VRM LipSync)
            sourceNode.connect(audioContext.destination);
            avatarHandler.setupAudioLipSync(audioContext, sourceNode);

            sourceNode.start(0);

            sourceNode.onended = () => {
                sourceNode.disconnect();
                avatarHandler.stopAudioLipSync();
                statusText.innerText = "System Ready.";

                // Reset UI based on mode
                if (isVoiceMode) {
                    recordBtn.innerHTML = '<span style="font-size: 32px;">💬</span><span>AIBT</span>';
                    recordBtn.disabled = false;
                } else {
                    sendTextBtn.disabled = false;
                    textInputField.disabled = false;
                    textInputField.value = ''; // clear input for next message
                    textInputField.focus();
                }
            };
        });
}
