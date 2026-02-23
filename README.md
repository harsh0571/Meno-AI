# Aria: Menopause AI Companion

Aria is a highly conversational, empathetic 3D AI companion designed specifically to provide emotional validation, holistic wellness advice, and medical facts to women navigating menopause and perimenopause. 

She is strictly domain-restricted to women's health to ensure a safe, focused, and deeply supportive user experience.

![Aria Companion interface screenshot holding placeholder]

## Features
- **🎙️ Voice & ⌨️ Text Modes**: Interact effortlessly via microphone (with intelligent silence auto-stop detection) or type your queries directly.
- **🗣️ Natural Human Voice**: Powered by high-quality Microsoft Edge Neural TTS, ensuring Aria speaks with profound emotional warmth and empathy.
- **🩺 Multimodal Diagnosis**: Users can attach images (like skin changes or medical reports) alongside their text/voice query for Llama Vision to analyze contextually.
- **🧠 Domain Restricted**: Hard-coded guardrails prevent the AI from discussing off-topic concepts (sports, coding, politics) to maintain the integrity of the medical companion experience.
- **📚 Curated Knowledge Base**: Features a lightweight Retrieval-Augmented Generation (RAG) system injecting curated menopause facts directly into her system context.

## Tech Stack
- **Frontend**: Vanilla HTML/CSS/JS, Three.js, `@pixiv/three-vrm` (for 3D avatar rendering and audio lip-syncing).
- **Backend**: FastAPI (Python), Uvicorn.
- **AI Models**: Groq (Whisper-Large-V3 for STT, Llama-4-Vision for Chat), `edge-tts` (for TTS).

---

## Setup & Installation

### 1. Clone the Repository
```bash
git clone https://github.com/yourusername/meno-ai.git
cd meno-ai
```

### 2. Backend Setup
Create a Python virtual environment and install the required dependencies:
```bash
python -m venv venv

# Windows
venv\Scripts\activate

# Mac/Linux
source venv/bin/activate

pip install -r requirements.txt
```

### 3. Environment Variables
You MUST create a `.env` file in the root directory to store your private API keys.
```bash
# Create a .env file
touch .env
```
Inside your `.env` file, add the following (replace with your actual Groq key):
```env
GROQ_API_KEY=your_groq_api_key_here
```
*(Optional)* If you wish to use ElevenLabs instead of the default free Edge-TTS, also add `ELEVENLABS_API_KEY=your_key`.

### 4. Running the Application
The application requires running both the FastAPI backend and a simple local HTTP server for the frontend.

**Start the Backend:**
Run the provided startup script:
```bash
# Windows
start_backend.bat

# Mac/Linux
bash start_backend.sh
```
*(The backend will run on `http://127.0.0.1:8000`)*

**Start the Frontend:**
Open a new terminal, navigate to the `frontend/` folder, and start a web server:
```bash
cd frontend
python -m http.server 3000
```

### 5. Access the App
Open your browser and navigate to: **`http://localhost:3000`**

---
*Note: Make sure your 3D `.vrm` avatar model file is placed in `frontend/avatar.vrm` so the Three.js renderer can load the visual companion.*
